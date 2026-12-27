package com.salescrm.tracking

import android.Manifest
import android.app.Activity
import android.content.Intent
import android.media.MediaRecorder
import android.net.Uri
import android.os.Build
import android.provider.DocumentsContract
import com.facebook.react.bridge.ActivityEventListener
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.BaseActivityEventListener
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.salescrm.specs.NativeTrackerSpec
import java.io.File
import java.util.concurrent.Executors

class TrackerModule(private val app: ReactApplicationContext) : NativeTrackerSpec(app) {
  private val background = Executors.newSingleThreadExecutor()
  private var folderPromise: Promise? = null
  private var recorder: MediaRecorder? = null
  private var noteFile: File? = null

  private val pickerResult: ActivityEventListener = object : BaseActivityEventListener() {
    override fun onActivityResult(activity: Activity, requestCode: Int, resultCode: Int, data: Intent?) {
      if (requestCode != PICK_FOLDER) return
      val promise = folderPromise ?: return
      folderPromise = null
      val uri = data?.data
      if (resultCode != Activity.RESULT_OK || uri == null) { promise.resolve(null); return }
      try {
        app.contentResolver.takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION)
        Prefs(app).recordingsFolder = uri.toString()
        promise.resolve(folderName(uri.toString()))
      } catch (e: Exception) {
        promise.reject("folder", "Android did not allow that folder", e)
      }
    }
  }

  init { app.addActivityEventListener(pickerResult) }

  override fun getName() = NAME

  private fun folderName(uri: String): String? =
    runCatching { DocumentsContract.getTreeDocumentId(Uri.parse(uri)).substringAfter(':') }.getOrNull()

  private fun inBackground(promise: Promise, work: () -> Any?) {
    background.execute {
      try { promise.resolve(work()) } catch (e: Exception) { promise.reject("tracker", e.message ?: "Something went wrong", e) }
    }
  }

  override fun configure(syncUrl: String, token: String, promise: Promise) = inBackground(promise) {
    require(syncUrl.startsWith("https://")) { "The sync address must be secure" }
    val prefs = Prefs(app)
    prefs.syncUrl = syncUrl
    prefs.token = token
    prefs.lastError = null
    prefs.registeredAt = System.currentTimeMillis()
    SyncWorker.schedule(app)
    null
  }

  override fun status(promise: Promise) = inBackground(promise) {
    val p = Prefs(app)
    Arguments.createMap().apply {
      putBoolean("connected", p.token != null)
      putBoolean("onDuty", p.onDuty)
      putString("folder", p.recordingsFolder?.let(::folderName))
      putDouble("lastSyncAt", p.lastSyncAt.toDouble())
      putString("lastError", p.lastError)
      putDouble("pending", Store.get(app).pendingCount().toDouble())
      putString("model", "${Build.MANUFACTURER} ${Build.MODEL}")
    }
  }

  override fun setDuty(on: Boolean, promise: Promise) = inBackground(promise) {
    if (on) DutyService.start(app) else {
      DutyService.stop(app)
      SyncWorker.soon(app, "end-day", 0)
    }
    null
  }

  override fun chooseFolder(promise: Promise) {
    val activity = app.currentActivity
    if (activity == null) { promise.reject("folder", "Open the app and try again"); return }
    folderPromise?.resolve(null)
    folderPromise = promise
    try {
      activity.startActivityForResult(
        Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION),
        PICK_FOLDER,
      )
    } catch (e: Exception) {
      folderPromise = null
      promise.reject("folder", "This phone has no folder picker", e)
    }
  }

  override fun syncNow(promise: Promise) = inBackground(promise) { SyncEngine.run(app) }

  override fun call(phone: String, promise: Promise) {
    try {
      val action = if (app.has(Manifest.permission.CALL_PHONE)) Intent.ACTION_CALL else Intent.ACTION_DIAL
      app.startActivity(Intent(action, Uri.fromParts("tel", phone, null)).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
      promise.resolve(null)
    } catch (e: Exception) {
      promise.reject("call", "This phone can't make calls", e)
    }
  }

  override fun startNote(promise: Promise) = inBackground(promise) {
    discardNote()
    val file = File(File(app.filesDir, "notes").apply { mkdirs() }, "${System.currentTimeMillis()}.m4a")
    noteFile = file
    @Suppress("DEPRECATION")
    val r = if (Build.VERSION.SDK_INT >= 31) MediaRecorder(app) else MediaRecorder()
    recorder = r
    try {
      r.setAudioSource(MediaRecorder.AudioSource.MIC)
      r.setOutputFormat(MediaRecorder.OutputFormat.MPEG_4)
      r.setAudioEncoder(MediaRecorder.AudioEncoder.AAC)
      r.setAudioEncodingBitRate(48_000)
      r.setAudioSamplingRate(44_100)
      r.setMaxDuration(5 * 60_000)
      r.setOutputFile(file.absolutePath)
      r.prepare()
      r.start()
    } catch (e: Exception) {
      discardNote()
      throw Exception("Could not start the microphone", e)
    }
    null
  }

  override fun stopNote(callId: String?, promise: Promise) = inBackground(promise) {
    val file = noteFile
    val saved = runCatching { recorder?.stop() }.isSuccess // fails if it was only a moment long
    recorder?.release()
    recorder = null
    noteFile = null
    if (file != null) {
      if (callId != null && saved) {
        Store.get(app).addNote(PendingNote(callId, file.absolutePath))
        SyncWorker.soon(app, "note", 0)
      } else {
        file.delete()
        if (callId != null) throw Exception("That note was too short")
      }
    }
    null
  }

  private fun discardNote() {
    runCatching { recorder?.stop() }
    recorder?.release()
    recorder = null
    noteFile?.delete()
    noteFile = null
  }

  override fun signOut(promise: Promise) = inBackground(promise) {
    discardNote()
    SyncWorker.cancel(app)
    SyncEngine.signOut(app)
    null
  }

  override fun invalidate() {
    app.removeActivityEventListener(pickerResult)
    background.execute { discardNote() }
    background.shutdown()
    super.invalidate()
  }

  companion object {
    const val NAME = "Tracker"
    private const val PICK_FOLDER = 4107
  }
}
