package com.salescrm.tracking

import android.content.Context
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkManager
import androidx.work.Worker
import androidx.work.WorkerParameters
import java.util.concurrent.TimeUnit

/** Android runs this every 15 minutes or so, even when the app is closed. */
class SyncWorker(context: Context, params: WorkerParameters) : Worker(context, params) {
  override fun doWork(): Result = if (SyncEngine.run(applicationContext)) Result.success() else Result.retry()

  companion object {
    private val online = Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build()

    fun schedule(context: Context) {
      WorkManager.getInstance(context).enqueueUniquePeriodicWork(
        "sync", ExistingPeriodicWorkPolicy.KEEP,
        PeriodicWorkRequestBuilder<SyncWorker>(15, TimeUnit.MINUTES).setConstraints(online).build(),
      )
    }

    fun soon(context: Context, name: String, delaySeconds: Long) {
      WorkManager.getInstance(context).enqueueUniqueWork(
        name, ExistingWorkPolicy.REPLACE,
        OneTimeWorkRequestBuilder<SyncWorker>().setConstraints(online).setInitialDelay(delaySeconds, TimeUnit.SECONDS).build(),
      )
    }

    fun cancel(context: Context) { WorkManager.getInstance(context).cancelUniqueWork("sync") }
  }
}
