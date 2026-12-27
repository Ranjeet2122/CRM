package com.salescrm.tracking

import android.content.ContentValues
import android.content.Context
import android.database.Cursor
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper

data class SyncedCall(val callId: String, val call: LoggedCall)
data class PendingNote(val callId: String, val path: String)
data class Point(val at: Long, val lat: Double, val lng: Double, val accuracy: Float)

/** Holds work until it has reached the server, so nothing is lost without internet. */
class Store private constructor(context: Context) : SQLiteOpenHelper(context, "tracker.db", null, 1) {
  companion object {
    @Volatile private var instance: Store? = null
    fun get(context: Context) = instance ?: synchronized(this) {
      instance ?: Store(context.applicationContext).also { instance = it }
    }
  }

  override fun onCreate(db: SQLiteDatabase) {
    db.execSQL("CREATE TABLE contacts (phoneKey TEXT PRIMARY KEY, name TEXT NOT NULL)")
    db.execSQL("CREATE TABLE calls (callId TEXT PRIMARY KEY, phoneKey TEXT NOT NULL, startedAt INTEGER NOT NULL, durationSec INTEGER NOT NULL, recorded INTEGER NOT NULL)")
    db.execSQL("CREATE TABLE points (at INTEGER PRIMARY KEY, lat REAL NOT NULL, lng REAL NOT NULL, accuracy REAL NOT NULL)")
    db.execSQL("CREATE TABLE notes (callId TEXT PRIMARY KEY, path TEXT NOT NULL)")
  }

  override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) = Unit

  private fun <T> list(sql: String, vararg args: String, read: (Cursor) -> T): List<T> =
    readableDatabase.rawQuery(sql, args).use { c -> buildList { while (c.moveToNext()) add(read(c)) } }

  fun setContacts(rows: Map<String, String>) {
    val db = writableDatabase
    db.beginTransaction()
    try {
      db.delete("contacts", null, null)
      for ((key, name) in rows) {
        db.insertWithOnConflict("contacts", null, ContentValues().apply { put("phoneKey", key); put("name", name) }, SQLiteDatabase.CONFLICT_REPLACE)
      }
      db.setTransactionSuccessful()
    } finally {
      db.endTransaction()
    }
  }

  fun contactKeys(): Set<String> = list("SELECT phoneKey FROM contacts") { it.getString(0) }.toSet()

  fun saveCall(callId: String, call: LoggedCall, recorded: Boolean) {
    writableDatabase.insertWithOnConflict("calls", null, ContentValues().apply {
      put("callId", callId); put("phoneKey", call.phoneKey); put("startedAt", call.startedAt)
      put("durationSec", call.durationSec); put("recorded", if (recorded) 1 else 0)
    }, SQLiteDatabase.CONFLICT_IGNORE)
  }

  fun syncedKeys(): Set<String> = list("SELECT startedAt, phoneKey FROM calls") { "${it.getLong(0)}_${it.getString(1)}" }.toSet()

  fun callsWithoutRecording(since: Long): List<SyncedCall> =
    list("SELECT callId, phoneKey, startedAt, durationSec FROM calls WHERE recorded = 0 AND durationSec > 0 AND startedAt > ?", since.toString()) {
      SyncedCall(it.getString(0), LoggedCall(it.getString(1), it.getLong(2), it.getLong(3)))
    }

  fun markRecorded(callId: String) {
    writableDatabase.update("calls", ContentValues().apply { put("recorded", 1) }, "callId = ?", arrayOf(callId))
  }

  fun addPoint(p: Point) {
    writableDatabase.insertWithOnConflict("points", null, ContentValues().apply {
      put("at", p.at); put("lat", p.lat); put("lng", p.lng); put("accuracy", p.accuracy)
    }, SQLiteDatabase.CONFLICT_IGNORE)
  }

  fun points(): List<Point> = list("SELECT at, lat, lng, accuracy FROM points ORDER BY at LIMIT 500") {
    Point(it.getLong(0), it.getDouble(1), it.getDouble(2), it.getFloat(3))
  }

  fun removePointsUpTo(at: Long) { writableDatabase.delete("points", "at <= ?", arrayOf(at.toString())) }

  /** A newer note for the same call replaces the old one. */
  fun addNote(n: PendingNote) {
    writableDatabase.insertWithOnConflict("notes", null, ContentValues().apply { put("callId", n.callId); put("path", n.path) }, SQLiteDatabase.CONFLICT_REPLACE)
  }

  fun notes(): List<PendingNote> = list("SELECT callId, path FROM notes") { PendingNote(it.getString(0), it.getString(1)) }

  fun removeNote(n: PendingNote) { writableDatabase.delete("notes", "callId = ? AND path = ?", arrayOf(n.callId, n.path)) }

  fun clear() = listOf("contacts", "calls", "points", "notes").forEach { writableDatabase.delete(it, null, null) }

  fun pendingCount(): Int = notes().size + points().size
}
