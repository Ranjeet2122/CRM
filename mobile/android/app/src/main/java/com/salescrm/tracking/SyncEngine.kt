package com.salescrm.tracking

import android.content.Context
import android.net.Uri
import android.os.BatteryManager
import java.io.File
import org.json.JSONArray
import org.json.JSONObject

/** Sends CRM calls, recordings, voice notes and on-duty locations to the server. */
object SyncEngine {
  private const val DAY = 86_400_000L
  private const val CALL_WINDOW = 7 * DAY
  private const val RECORDING_WINDOW = 2 * DAY

  /** Returns true if everything went through. One sync runs at a time. */
  @Synchronized
  fun run(context: Context): Boolean {
    val prefs = Prefs(context)
    val api = Api(prefs.syncUrl ?: return true, prefs.token ?: return true)
    val store = Store.get(context)
    return try {
      refreshContacts(api, store, prefs)
      val log = sendCallsAndPlaces(context, api, store, prefs)
      val problems = sendAudio(context, api, store, prefs, log.map { it.call })
      prefs.lastSyncAt = System.currentTimeMillis()
      prefs.lastError = problems
      problems == null
    } catch (e: SignedOutException) {
      signOut(context)
      Prefs(context).lastError = e.message
      true
    } catch (e: Exception) {
      prefs.lastError = e.message ?: "Could not sync"
      false
    }
  }

  fun signOut(context: Context) {
    DutyService.stop(context)
    val store = Store.get(context)
    store.notes().forEach { File(it.path).delete() }
    store.clear()
    Prefs(context).clear()
  }

  private fun refreshContacts(api: Api, store: Store, prefs: Prefs) {
    val r = api.post(JSONObject().put("action", "contacts"))
    prefs.locationMinutes = r.getInt("locationIntervalMinutes")
    store.setContacts(r.getJSONArray("contacts").objects().associate { it.getString("phoneKey") to it.getString("name") })
  }

  private fun sendCallsAndPlaces(context: Context, api: Api, store: Store, prefs: Prefs): List<LogEntry> {
    val log = PhoneData.recentCalls(context, maxOf(prefs.registeredAt, System.currentTimeMillis() - CALL_WINDOW))
    val crm = store.contactKeys()
    val done = store.syncedKeys()
    val fresh = log.filter { it.call.phoneKey in crm && "${it.call.startedAt}_${it.call.phoneKey}" !in done }
    val battery = context.getSystemService(BatteryManager::class.java).getIntProperty(BatteryManager.BATTERY_PROPERTY_CAPACITY)
    // Always one request, so the CRM knows this phone is alive.
    for (batch in fresh.chunked(100).ifEmpty { listOf(emptyList()) }) {
      val points = store.points()
      val r = api.post(
        JSONObject().put("action", "sync").put("battery", battery)
          .put("calls", JSONArray(batch.map {
            JSONObject().put("phoneKey", it.call.phoneKey).put("direction", it.direction).put("status", it.status)
              .put("startedAt", it.call.startedAt).put("durationSec", it.call.durationSec)
          }))
          .put("locations", JSONArray(points.map {
            JSONObject().put("at", it.at).put("lat", it.lat).put("lng", it.lng).put("accuracy", it.accuracy.toDouble())
          })),
      )
      points.lastOrNull()?.let { store.removePointsUpTo(it.at) }
      val byKey = batch.associateBy { "${it.call.startedAt}_${it.call.phoneKey}" }
      for (c in r.getJSONArray("calls").objects()) {
        if (c.isNull("callId")) continue
        val entry = byKey["${c.getLong("startedAt")}_${c.getString("phoneKey")}"] ?: continue
        store.saveCall(c.getString("callId"), entry.call, c.getBoolean("hasRecording"))
      }
      if (!r.getBoolean("onDuty") && prefs.onDuty) DutyService.stop(context)
    }
    return log
  }

  /** One bad file must not block the rest, so problems are collected and tried again next time. */
  private fun sendAudio(context: Context, api: Api, store: Store, prefs: Prefs, log: List<LoggedCall>): String? {
    var problem: String? = null
    fun attempt(block: () -> Unit) {
      try { block() } catch (e: SignedOutException) { throw e } catch (e: Exception) { problem = e.message ?: "Could not upload audio" }
    }
    for (note in store.notes()) attempt {
      val file = File(note.path)
      if (file.length() > 0) api.upload(note.callId, "voiceNote", "m4a", file.length()) { file.inputStream() }
      store.removeNote(note)
      file.delete()
    }
    val folder = prefs.recordingsFolder ?: return problem
    val waiting = store.callsWithoutRecording(System.currentTimeMillis() - RECORDING_WINDOW)
    if (waiting.isEmpty()) return problem
    attempt {
      val files = PhoneData.recordings(context, folder, waiting.minOf { it.call.startedAt }).toMutableList()
      for (w in waiting) attempt {
        // Use the log's copy of the call, so it compares equal when working out whose file it is.
        val call = log.find { it.startedAt == w.call.startedAt && it.phoneKey == w.call.phoneKey } ?: w.call
        val match = RecordingMatcher.find(call, files, log)
        if (match != null) {
          files.remove(match)
          api.upload(w.callId, "recording", match.name.substringAfterLast('.').lowercase(), match.size) {
            context.contentResolver.openInputStream(Uri.parse(match.uri)) ?: throw Exception("Could not open ${match.name}")
          }
          store.markRecorded(w.callId)
        }
      }
    }
    return problem
  }

  private fun JSONArray.objects() = (0 until length()).map { getJSONObject(it) }
}
