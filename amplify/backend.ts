import { defineBackend } from '@aws-amplify/backend';
import { FunctionUrlAuthType, type Function as LambdaFunction } from 'aws-cdk-lib/aws-lambda';
import { PolicyStatement } from 'aws-cdk-lib/aws-iam';
import { auth } from './auth/resource';
import { data } from './data/resource';
import { crmApi } from './functions/crm-api/resource';
import { storage } from './storage/resource';

const backend = defineBackend({ auth, data, storage, crmApi });

// Only admins create accounts.
backend.auth.resources.cfnResources.cfnUserPool.adminCreateUserConfig = { allowAdminCreateUserOnly: true };

const lambda = backend.crmApi.resources.lambda as LambdaFunction;

for (const [name, table] of Object.entries(backend.data.resources.tables)) {
  lambda.addEnvironment(`TABLE_${name.toUpperCase()}`, table.tableName);
  lambda.addToRolePolicy(new PolicyStatement({
    actions: ['dynamodb:GetItem', 'dynamodb:PutItem', 'dynamodb:UpdateItem', 'dynamodb:DeleteItem', 'dynamodb:Query', 'dynamodb:Scan'],
    resources: [table.tableArn, `${table.tableArn}/index/*`],
  }));
}
for (const table of Object.values(backend.data.resources.cfnResources.amplifyDynamoDbTables)) {
  table.pointInTimeRecoveryEnabled = true;
}
backend.data.resources.cfnResources.amplifyDynamoDbTables.LocationPoint!.timeToLiveAttribute = {
  attributeName: 'expiresAt', enabled: true,
};

const bucket = backend.storage.resources.bucket;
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
