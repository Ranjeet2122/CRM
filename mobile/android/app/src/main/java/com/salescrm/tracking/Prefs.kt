package com.salescrm.tracking

import android.content.Context
import androidx.core.content.edit

/** App-private settings. The device token can only sync this person's own CRM calls. */
class Prefs(context: Context) {
  private val p = context.applicationContext.getSharedPreferences("tracker", Context.MODE_PRIVATE)

  var token: String?
    get() = p.getString("token", null)
    set(v) = p.edit { putString("token", v) }
  var syncUrl: String?
    get() = p.getString("syncUrl", null)
    set(v) = p.edit { putString("syncUrl", v) }
  /** Calls from before the phone was connected are never read. */
  var registeredAt: Long
    get() = p.getLong("registeredAt", 0)
    set(v) = p.edit { putLong("registeredAt", v) }
  var onDuty: Boolean
    get() = p.getBoolean("onDuty", false)
    set(v) = p.edit { putBoolean("onDuty", v) }
  var recordingsFolder: String?
    get() = p.getString("recordingsFolder", null)
    set(v) = p.edit { putString("recordingsFolder", v) }
  var locationMinutes: Int
    get() = p.getInt("locationMinutes", 10)
    set(v) = p.edit { putInt("locationMinutes", v) }
  var lastSyncAt: Long
    get() = p.getLong("lastSyncAt", 0)
    set(v) = p.edit { putLong("lastSyncAt", v) }
  var lastError: String?
    get() = p.getString("lastError", null)
    set(v) = p.edit { putString("lastError", v) }

  fun clear() = p.edit { clear() }
}
