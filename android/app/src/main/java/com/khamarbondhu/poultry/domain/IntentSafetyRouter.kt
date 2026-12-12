package com.khamarbondhu.poultry.domain

enum class AssistantIntent {
    GENERAL_QUESTION,
    HEALTH_TRIAGE,
    IMAGE_HEALTH_ASSESSMENT,
    FEED_GUIDANCE,
    VACCINATION_INFORMATION,
    MEDICATION_INFORMATION,
    WEB_RESEARCH
}

enum class UrgencyLevel { ROUTINE, PROMPT_VET, EMERGENCY }

data class IntentDecision(
    val intent: AssistantIntent,
    val urgency: UrgencyLevel,
    val imageGenerationBlocked: Boolean = true
)

object IntentSafetyRouter {
    private val emergencyTerms = listOf(
        "হঠাৎ অনেক মারা", "শ্বাসকষ্ট", "ঘাড় বাঁকা", "রক্ত পায়খানা",
        "sudden high mortality", "gasping", "twisted neck", "paralysis", "bloody droppings"
    )

    private val healthTerms = listOf(
        "অসুস্থ", "রোগ", "পায়খানা", "ঝিমাচ্ছে", "মারা যাচ্ছে",
        "sick", "disease", "droppings", "diarrhea", "mortality", "symptom"
    )

    private val medicationTerms = listOf("ওষুধ", "অ্যান্টিবায়োটিক", "ডোজ", "antibiotic", "dosage", "medicine")
    private val vaccineTerms = listOf("টিকা", "ভ্যাকসিন", "রানীক্ষেত", "গামবোরো", "vaccine", "newcastle", "gumboro")
    private val feedTerms = listOf("খাবার", "ফিড", "রেশন", "feed", "nutrition", "ration", "fcr")

    fun route(
        message: String,
        isVoiceTranscript: Boolean,
        hasUploadedImage: Boolean
    ): IntentDecision {
        val lower = message.lowercase()
        val urgency = when {
            emergencyTerms.any { lower.contains(it) } -> UrgencyLevel.EMERGENCY
            healthTerms.any { lower.contains(it) } -> UrgencyLevel.PROMPT_VET
            else -> UrgencyLevel.ROUTINE
        }

        // Voice transcripts NEVER trigger image generation; uploaded images always route to assessment.
        if (hasUploadedImage) {
            return IntentDecision(AssistantIntent.IMAGE_HEALTH_ASSESSMENT, urgency, imageGenerationBlocked = true)
        }

        val intent = when {
            medicationTerms.any { lower.contains(it) } -> AssistantIntent.MEDICATION_INFORMATION
            vaccineTerms.any { lower.contains(it) } -> AssistantIntent.VACCINATION_INFORMATION
            healthTerms.any { lower.contains(it) } || urgency == UrgencyLevel.EMERGENCY -> AssistantIntent.HEALTH_TRIAGE
            feedTerms.any { lower.contains(it) } -> AssistantIntent.FEED_GUIDANCE
            else -> AssistantIntent.GENERAL_QUESTION
        }

        return IntentDecision(
            intent = intent,
            urgency = urgency,
            imageGenerationBlocked = isVoiceTranscript || true
        )
    }
}
