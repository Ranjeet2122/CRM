import { defineBackend } from '@aws-amplify/backend';
import { FunctionUrlAuthType, type Function as LambdaFunction } from 'aws-cdk-lib/aws-lambda';
import { Duration, Stack } from 'aws-cdk-lib';
import { Alarm, ComparisonOperator, Dashboard, GraphWidget, LogQueryWidget, TreatMissingData } from 'aws-cdk-lib/aws-cloudwatch';
import { SnsAction } from 'aws-cdk-lib/aws-cloudwatch-actions';
import { PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { SqsEventSource } from 'aws-cdk-lib/aws-lambda-event-sources';
import { Topic } from 'aws-cdk-lib/aws-sns';
import { EmailSubscription } from 'aws-cdk-lib/aws-sns-subscriptions';
import { Queue } from 'aws-cdk-lib/aws-sqs';
import { auth } from './auth/resource';
import { data } from './data/resource';
import { crmApi } from './functions/crm-api/resource';
import { storage } from './storage/resource';

const backend = defineBackend({ auth, data, storage, crmApi });
/** Set by Amplify Hosting. Missing for a developer's own sandbox, which must stay easy to delete. */
const isLive = !!process.env.AWS_BRANCH;

// Only admins create accounts.
backend.auth.resources.cfnResources.cfnUserPool.adminCreateUserConfig = { allowAdminCreateUserOnly: true };
if (isLive) backend.auth.resources.cfnResources.cfnUserPool.deletionProtection = 'ACTIVE';

const lambda = backend.crmApi.resources.lambda as LambdaFunction;

for (const [name, table] of Object.entries(backend.data.resources.tables)) {
  lambda.addEnvironment(`TABLE_${name.toUpperCase()}`, table.tableName);
  lambda.addToRolePolicy(new PolicyStatement({
    actions: ['dynamodb:GetItem', 'dynamodb:PutItem', 'dynamodb:UpdateItem', 'dynamodb:DeleteItem', 'dynamodb:Query', 'dynamodb:Scan',
      'dynamodb:BatchGetItem', 'dynamodb:BatchWriteItem'],
    resources: [table.tableArn, `${table.tableArn}/index/*`],
  }));
}
for (const table of Object.values(backend.data.resources.cfnResources.amplifyDynamoDbTables)) {
  table.pointInTimeRecoveryEnabled = true; // any second of the last 35 days can be restored
  table.deletionProtectionEnabled = isLive;
}
for (const name of ['LocationPoint', 'System'] as const) {
  backend.data.resources.cfnResources.amplifyDynamoDbTables[name]!.timeToLiveAttribute = { attributeName: 'expiresAt', enabled: true };
}

const bucket = backend.storage.resources.bucket;
// A replaced or deleted recording can be brought back for 30 days.
const cfnBucket = backend.storage.resources.cfnResources.cfnBucket;
cfnBucket.versioningConfiguration = { status: 'Enabled' };
cfnBucket.lifecycleConfiguration = {
  rules: [{ id: 'old-versions', status: 'Enabled', noncurrentVersionExpiration: { noncurrentDays: 30 }, abortIncompleteMultipartUpload: { daysAfterInitiation: 7 } }],
};
lambda.addEnvironment('AUDIO_BUCKET', bucket.bucketName);
lambda.addToRolePolicy(new PolicyStatement({
  actions: ['s3:GetObject', 's3:PutObject'],
  resources: [`${bucket.bucketArn}/recordings/*`, `${bucket.bucketArn}/voice-notes/*`],
}));
// Lets S3 answer "not found" instead of "forbidden" when an upload never arrived.
lambda.addToRolePolicy(new PolicyStatement({ actions: ['s3:ListBucket'], resources: [bucket.bucketArn] }));

const userPool = backend.auth.resources.userPool;
lambda.addEnvironment('USER_POOL_ID', userPool.userPoolId);
lambda.addToRolePolicy(new PolicyStatement({
  actions: [
    'cognito-idp:AdminCreateUser', 'cognito-idp:AdminDisableUser', 'cognito-idp:AdminEnableUser',
    'cognito-idp:AdminUserGlobalSignOut', 'cognito-idp:AdminGetUser',
  ],
  resources: [userPool.userPoolArn],
}));

// Phones sync here with their own device token, even while the app is closed.
const deviceUrl = lambda.addFunctionUrl({ authType: FunctionUrlAuthType.NONE });
backend.addOutput({ custom: { deviceSyncUrl: deviceUrl.url } });

const stack = Stack.of(lambda);

// Imports run here, so nobody waits for them in the browser.
const failedJobs = new Queue(stack, 'FailedJobs', { retentionPeriod: Duration.days(14), enforceSSL: true });
const jobs = new Queue(stack, 'Jobs', {
  visibilityTimeout: Duration.minutes(3), enforceSSL: true, deadLetterQueue: { queue: failedJobs, maxReceiveCount: 3 },
});
jobs.grantSendMessages(lambda);
lambda.addEnvironment('JOBS_QUEUE_URL', jobs.queueUrl);
lambda.addEventSource(new SqsEventSource(jobs, { batchSize: 1, maxConcurrency: 2, reportBatchItemFailures: true }));

// Timings of every request in AWS X-Ray, next to the OpenTelemetry spans the function logs itself.
backend.crmApi.resources.cfnResources.cfnFunction.tracingConfig = { mode: 'Active' };
lambda.addToRolePolicy(new PolicyStatement({ actions: ['xray:PutTraceSegments', 'xray:PutTelemetryRecords'], resources: ['*'] }));

// Alarms. Set ALERT_EMAIL in Amplify's environment variables to get them by email.
const period = Duration.minutes(5);
const p95 = lambda.metricDuration({ statistic: 'p95', period });
const alarms = [
  new Alarm(stack, 'SlowApi', {
    alarmDescription: 'CRM is slow: 1 in 20 requests takes over 2 seconds', metric: p95, threshold: 2000,
    evaluationPeriods: 3, comparisonOperator: ComparisonOperator.GREATER_THAN_THRESHOLD, treatMissingData: TreatMissingData.NOT_BREACHING,
  }),
  new Alarm(stack, 'FailingApi', {
    alarmDescription: 'CRM requests are crashing', metric: lambda.metricErrors({ period }), threshold: 5,
    evaluationPeriods: 1, treatMissingData: TreatMissingData.NOT_BREACHING,
  }),
  new Alarm(stack, 'StuckJobs', {
    alarmDescription: 'An import failed three times', metric: failedJobs.metricApproximateNumberOfMessagesVisible({ period }), threshold: 1,
    evaluationPeriods: 1, treatMissingData: TreatMissingData.NOT_BREACHING,
  }),
];
if (process.env.ALERT_EMAIL) {
  const alerts = new Topic(stack, 'Alerts');
  alerts.addSubscription(new EmailSubscription(process.env.ALERT_EMAIL));
  for (const a of alarms) a.addAlarmAction(new SnsAction(alerts));
}
new Dashboard(stack, 'Health', {
  widgets: [[
    new GraphWidget({ title: 'Response time, p50 and p95 (ms)', width: 12, left: [lambda.metricDuration({ statistic: 'p50', period }), p95] }),
    new GraphWidget({ title: 'Requests and crashes', width: 12, left: [lambda.metricInvocations({ period }), lambda.metricErrors({ period })] }),
  ], [
    new LogQueryWidget({
      title: 'p95 by operation', width: 24, logGroupNames: [`/aws/lambda/${lambda.functionName}`],
      queryLines: ["filter msg = 'request'", 'stats pct(ms, 95) as p95, count(*) as requests, sum(failed) as failures by kind, op', 'sort p95 desc'],
    }),
  ]],
});
