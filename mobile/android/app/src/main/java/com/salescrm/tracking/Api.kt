package com.salescrm.tracking

import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import org.json.JSONObject

class SignedOutException : Exception("This phone is signed out")

class Api(private val url: String, private val token: String) {
  fun post(body: JSONObject): JSONObject {
    val c = URL(url).openConnection() as HttpURLConnection
    try {
      c.requestMethod = "POST"
      c.connectTimeout = 15_000
      c.readTimeout = 40_000
      c.doOutput = true
      c.setRequestProperty("Content-Type", "application/json")
      c.setRequestProperty("Authorization", "Bearer $token")
      c.outputStream.use { it.write(body.toString().toByteArray()) }
      if (c.responseCode == 401) throw SignedOutException()
      val ok = c.responseCode in 200..299
      val text = (if (ok) c.inputStream else c.errorStream)?.bufferedReader()?.use { it.readText() }.orEmpty()
      if (!ok) throw Exception(runCatching { JSONObject(text).getString("error") }.getOrDefault("Server error ${c.responseCode}"))
      return JSONObject(text)
    } finally {
      c.disconnect()
    }
  }

  /** Uploads straight to private storage with a one-time link, then tells the CRM it arrived. */
  fun upload(callId: String, kind: String, ext: String, size: Long, open: () -> InputStream) {
    val target = post(JSONObject().put("action", "uploadUrl").put("callId", callId).put("kind", kind).put("ext", ext).put("size", size))
    val c = URL(target.getString("url")).openConnection() as HttpURLConnection
    try {
      c.requestMethod = "PUT"
      c.connectTimeout = 15_000
      c.readTimeout = 60_000
      c.doOutput = true
      c.setFixedLengthStreamingMode(size)
      c.setRequestProperty("Content-Type", target.getString("contentType"))
      open().use { input -> c.outputStream.use { input.copyTo(it) } }
      if (c.responseCode !in 200..299) throw Exception("Upload failed (${c.responseCode})")
    } finally {
      c.disconnect()
    }
    post(JSONObject().put("action", "uploaded").put("callId", callId).put("kind", kind).put("ext", ext))
  }
}
