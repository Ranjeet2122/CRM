package com.salescrm.tracking

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.provider.CallLog
import android.provider.DocumentsContract
import androidx.core.content.ContextCompat

fun Context.has(permission: String) =
  ContextCompat.checkSelfPermission(this, permission) == PackageManager.PERMISSION_GRANTED

data class LogEntry(val call: LoggedCall, val direction: String, val status: String)

object PhoneData {
  val AUDIO = setOf("mp3", "m4a", "mp4", "aac", "amr", "3gp", "wav", "ogg", "opus")
  private const val MAX_DEPTH = 3

  /** Reads recent calls into memory. Only the ones matching CRM numbers ever leave the phone. */
  fun recentCalls(context: Context, since: Long): List<LogEntry> {
    if (!context.has(Manifest.permission.READ_CALL_LOG)) return emptyList()
    val cols = arrayOf(CallLog.Calls.NUMBER, CallLog.Calls.TYPE, CallLog.Calls.DATE, CallLog.Calls.DURATION)
    return context.contentResolver.query(
      CallLog.Calls.CONTENT_URI, cols, "${CallLog.Calls.DATE} > ?", arrayOf(since.toString()), "${CallLog.Calls.DATE} ASC",
    )?.use { c ->
      buildList {
        while (c.moveToNext()) {
          val duration = c.getLong(3)
          val (direction, status) = when (c.getInt(1)) {
            CallLog.Calls.OUTGOING_TYPE -> "OUTGOING" to if (duration > 0) "CONNECTED" else "NOT_ANSWERED"
            CallLog.Calls.INCOMING_TYPE -> "INCOMING" to if (duration > 0) "CONNECTED" else "MISSED"
            CallLog.Calls.MISSED_TYPE -> "INCOMING" to "MISSED"
            CallLog.Calls.REJECTED_TYPE, CallLog.Calls.BLOCKED_TYPE -> "INCOMING" to "REJECTED"
            else -> continue
          }
          add(LogEntry(LoggedCall(RecordingMatcher.phoneKey(c.getString(0).orEmpty()), c.getLong(2), duration), direction, status))
        }
      }
    }.orEmpty()
  }

  /** Lists audio saved since a time, in the one folder the executive chose. */
  fun recordings(context: Context, folder: String, since: Long): List<AudioFile> {
    val tree = Uri.parse(folder)
    val out = mutableListOf<AudioFile>()
    fun walk(id: String, depth: Int) {
      val children = DocumentsContract.buildChildDocumentsUriUsingTree(tree, id)
      val cols = arrayOf(
        DocumentsContract.Document.COLUMN_DOCUMENT_ID, DocumentsContract.Document.COLUMN_DISPLAY_NAME,
        DocumentsContract.Document.COLUMN_MIME_TYPE, DocumentsContract.Document.COLUMN_LAST_MODIFIED, DocumentsContract.Document.COLUMN_SIZE,
      )
      context.contentResolver.query(children, cols, null, null, null)?.use { c ->
        while (c.moveToNext()) {
          val docId = c.getString(0)
          val name = c.getString(1).orEmpty()
          if (c.getString(2) == DocumentsContract.Document.MIME_TYPE_DIR) {
            if (depth < MAX_DEPTH) walk(docId, depth + 1)
          } else if (c.getLong(3) >= since && name.substringAfterLast('.', "").lowercase() in AUDIO) {
            out += AudioFile(DocumentsContract.buildDocumentUriUsingTree(tree, docId).toString(), name, c.getLong(3), c.getLong(4))
          }
        }
      }
    }
    walk(DocumentsContract.getTreeDocumentId(tree), 0)
    return out
  }
}
