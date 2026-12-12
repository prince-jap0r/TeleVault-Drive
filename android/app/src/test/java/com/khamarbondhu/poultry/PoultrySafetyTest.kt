package com.khamarbondhu.poultry

import com.khamarbondhu.poultry.domain.AssistantIntent
import com.khamarbondhu.poultry.domain.FeedStage
import com.khamarbondhu.poultry.domain.IntentSafetyRouter
import com.khamarbondhu.poultry.domain.PoultryCalculator
import com.khamarbondhu.poultry.domain.UrgencyLevel
import org.junit.Assert.*
import org.junit.Test

class PoultrySafetyTest {
    @Test
    fun voiceTranscriptNeverTriggersImageGeneration() {
        val decision = IntentSafetyRouter.route(
            message = "আমার মুরগির ছবি দেখে বলুন বা ছবি তৈরি করুন",
            isVoiceTranscript = true,
            hasUploadedImage = false
        )
        assertTrue(decision.imageGenerationBlocked)
        assertNotEquals(AssistantIntent.IMAGE_HEALTH_ASSESSMENT, decision.intent)
    }

    @Test
    fun uploadedPhotoRoutesToImageHealthAssessment() {
        val decision = IntentSafetyRouter.route(
            message = "Check droppings",
            isVoiceTranscript = false,
            hasUploadedImage = true
        )
        assertEquals(AssistantIntent.IMAGE_HEALTH_ASSESSMENT, decision.intent)
        assertTrue(decision.imageGenerationBlocked)
    }

    @Test
    fun emergencySymptomsTriggerImmediateVetEscalation() {
        val decision = IntentSafetyRouter.route(
            message = "হঠাৎ অনেক মারা যাচ্ছে এবং শ্বাসকষ্ট হচ্ছে",
            isVoiceTranscript = false,
            hasUploadedImage = false
        )
        assertEquals(UrgencyLevel.EMERGENCY, decision.urgency)
    }

    @Test
    fun fcrAndFeedCalculationsGuardDivZeroAndReturnMinorUnits() {
        assertFalse(PoultryCalculator.calculateFcr(100.0, 0.0).valid)
        assertEquals(1.6, PoultryCalculator.calculateFcr(320.0, 200.0).value!!, 0.01)

        val plan = PoultryCalculator.calculateFeedPlan("broiler", 18, 500, 7, 68.5)
        assertTrue(plan.valid)
        assertEquals(FeedStage.GROWER, plan.stage)
        assertEquals(46.0, plan.dailyTotalKg, 0.01)
        assertEquals(2205700L, plan.estimatedCostMinor)
    }
}
