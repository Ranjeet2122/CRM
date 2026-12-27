package com.salescrm.tracking

import android.Manifest
import android.annotation.SuppressLint
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.database.ContentObserver
import android.location.Location
import android.location.LocationListener
import android.location.LocationManager
import android.os.Bundle
import android.os.Handler
import android.os.IBinder
import android.os.Looper
import android.provider.CallLog
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import com.salescrm.MainActivity
import com.salescrm.R

/** Runs from "Start day" to "End day", with a notification that stays visible the whole time. */
class DutyService : Service() {
  private lateinit var locations: LocationManager
  private var started = false

  private val onLocation = object : LocationListener {
    override fun onLocationChanged(l: Location) {
      Store.get(this@DutyService).addPoint(Point(l.time, l.latitude, l.longitude, l.accuracy))
      SyncWorker.soon(this@DutyService, "location", 5)
    }
    override fun onProviderEnabled(provider: String) = Unit
    override fun onProviderDisabled(provider: String) = Unit
    @Deprecated("Needed on older Android versions")
    override fun onStatusChanged(provider: String?, status: Int, extras: Bundle?) = Unit
  }

  private val onCall = object : ContentObserver(Handler(Looper.getMainLooper())) {
    override fun onChange(selfChange: Boolean) {
      SyncWorker.soon(this@DutyService, "call", 5)
      SyncWorker.soon(this@DutyService, "recording", 90) // recorders can take a while to save
    }
  }

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    if (!Prefs(this).onDuty) { stopSelf(); return START_NOT_STICKY }
    try {
      ServiceCompat.startForeground(this, 1, notification(), ServiceInfo.FOREGROUND_SERVICE_TYPE_LOCATION)
    } catch (e: Exception) {
      // Android can refuse a restart in the background. The app starts it again when opened.
      stopSelf()
      return START_NOT_STICKY
    }
    if (!started) { started = true; begin() }
    return START_STICKY
  }

  @SuppressLint("MissingPermission")
  private fun begin() {
    locations = getSystemService(LocationManager::class.java)
    if (has(Manifest.permission.ACCESS_FINE_LOCATION) || has(Manifest.permission.ACCESS_COARSE_LOCATION)) {
      val every = Prefs(this).locationMinutes * 60_000L
      val available = locations.allProviders
      val providers = if ("fused" in available) listOf("fused") else listOf(LocationManager.GPS_PROVIDER, LocationManager.NETWORK_PROVIDER).filter { it in available }
      for (p in providers) runCatching { locations.requestLocationUpdates(p, every, 0f, onLocation, Looper.getMainLooper()) }
    }
    if (has(Manifest.permission.READ_CALL_LOG)) contentResolver.registerContentObserver(CallLog.Calls.CONTENT_URI, true, onCall)
  }

  override fun onDestroy() {
    if (started) {
      locations.removeUpdates(onLocation)
      contentResolver.unregisterContentObserver(onCall)
    }
    super.onDestroy()
  }

  private fun notification() = NotificationCompat.Builder(this, CHANNEL)
    .setSmallIcon(R.drawable.ic_duty)
    .setContentTitle("You're on duty")
    .setContentText("Sharing your location and CRM calls. End your day in the app to stop.")
    .setStyle(NotificationCompat.BigTextStyle())
    .setOngoing(true)
    .setContentIntent(PendingIntent.getActivity(this, 0, Intent(this, MainActivity::class.java), PendingIntent.FLAG_IMMUTABLE))
    .build()
    .also {
      getSystemService(NotificationManager::class.java)
        .createNotificationChannel(NotificationChannel(CHANNEL, "On duty", NotificationManager.IMPORTANCE_LOW))
    }

  companion object {
    private const val CHANNEL = "duty"

    fun start(context: Context) {
      Prefs(context).onDuty = true
      ContextCompat.startForegroundService(context, Intent(context, DutyService::class.java))
    }

    fun stop(context: Context) {
      Prefs(context).onDuty = false
      context.stopService(Intent(context, DutyService::class.java))
    }
  }
}
