package com.salescrm.tracking

data class AudioFile(val uri: String, val name: String, val modifiedAt: Long, val size: Long)

data class LoggedCall(val phoneKey: String, val startedAt: Long, val durationSec: Long, val name: String? = null) {
  val talkEnd get() = startedAt + durationSec * 1000
}

/**
 * Decides which file, if any, is the recording of a CRM call. It must never pick a personal
 * call's recording, so a file that could belong to a different call is left alone.
 */
object RecordingMatcher {
  private const val EARLY_MS = 10_000L
  private const val LATE_MS = 240_000L // ringing isn't part of the duration, and saving takes a moment
  private val INDIAN_NUMBER = Regex("""(?<!\d)(?:\+?91|0)?([6-9]\d{9})(?!\d)""")

  fun phoneKey(raw: String) = raw.filter(Char::isDigit).takeLast(10)

  fun find(call: LoggedCall, files: List<AudioFile>, allCalls: List<LoggedCall>): AudioFile? {
    val candidates = files.filter { it.size > 0 && it.modifiedAt in (call.talkEnd - EARLY_MS)..(call.talkEnd + LATE_MS) }
    val named = candidates.filter { f -> numbersIn(f.name).any { it == call.phoneKey } }
    if (named.isNotEmpty()) return named.minBy { kotlin.math.abs(it.modifiedAt - call.talkEnd) }
    return candidates
      .filter { numbersIn(it.name).isEmpty() && ownerOf(it, allCalls) == call }
      .minByOrNull { kotlin.math.abs(it.modifiedAt - call.talkEnd) }
  }

  private fun numbersIn(name: String) = INDIAN_NUMBER.findAll(name.replace(Regex("""[\s\-()]"""), "")).map { it.groupValues[1] }.toList()

  /** The last answered call that had ended when the file was saved. */
  private fun ownerOf(file: AudioFile, calls: List<LoggedCall>) =
    calls.filter { it.durationSec > 0 && it.talkEnd - EARLY_MS <= file.modifiedAt }.maxByOrNull { it.talkEnd }
}
