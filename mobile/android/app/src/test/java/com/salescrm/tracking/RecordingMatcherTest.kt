package com.salescrm.tracking

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class RecordingMatcherTest {
  private val t = 1_800_000_000_000L
  private val crm = LoggedCall("9876543210", t, 60)
  private fun file(name: String, afterStartSec: Long) = AudioFile(name, name, t + afterStartSec * 1000, 100)

  @Test fun matchesNumberInFileName() {
    val f = file("Call recording +91 98765 43210_20270115.m4a", 75)
    assertEquals(f, RecordingMatcher.find(crm, listOf(f), listOf(crm)))
  }

  @Test fun ignoresAnotherPersonsNumber() {
    assertNull(RecordingMatcher.find(crm, listOf(file("9123456789_20270115.m4a", 75)), listOf(crm)))
  }

  @Test fun acceptsNamedContactWhenItWasTheOnlyCall() {
    val f = file("Meera-20270115103355.m4a", 80)
    assertEquals(f, RecordingMatcher.find(crm, listOf(f), listOf(crm)))
  }

  @Test fun leavesFileThatBelongsToALaterPersonalCall() {
    val personal = LoggedCall("9000000000", t + 70_000, 20)
    assertNull(RecordingMatcher.find(crm, listOf(file("Mum.m4a", 95)), listOf(crm, personal)))
  }

  @Test fun ignoresFilesFromAnotherTime() {
    assertNull(RecordingMatcher.find(crm, listOf(file("9876543210.m4a", 900), file("9876543210.m4a", 5)), listOf(crm)))
  }

  @Test fun phoneKeyIsLastTenDigits() {
    assertEquals("9876543210", RecordingMatcher.phoneKey("+91 98765-43210"))
  }
}
