package com.khamarbondhu.poultry.data.model

data class ApiEnvelope<T>(
    val data: T?,
    val meta: ApiMeta?
)

data class ApiMeta(val requestId: String?)

data class ChatRequest(
    val message: String,
    val language: String = "bn",
    val inputType: String = "text",
    val flockContext: FlockContextPayload? = null
)

data class FlockContextPayload(
    val farmName: String? = null,
    val flockName: String? = null,
    val species: String? = null,
    val purpose: String? = null,
    val ageDays: Int? = null,
    val currentCount: Int? = null
)

data class SourceCitation(
    val title: String,
    val uri: String,
    val publisher: String? = null
)

data class ChatResponse(
    val answer: String,
    val intent: String,
    val urgency: String,
    val safetyNotice: String? = null,
    val sources: List<SourceCitation> = emptyList()
)

data class HealthAssessmentRequest(
    val language: String = "bn",
    val imageBase64: String? = null,
    val imageMimeType: String? = null,
    val observations: ObservationsPayload
)

data class ObservationsPayload(
    val species: String = "chicken",
    val purpose: String = "broiler",
    val ageDays: Int? = null,
    val flockSize: Int? = null,
    val affectedCount: Int? = null,
    val durationDays: Int? = null,
    val symptoms: List<String> = emptyList(),
    val mortalityLast24h: Int? = null,
    val notes: String? = null
)

data class PossibleCause(
    val name: String,
    val reasoning: String,
    val likelihoodNote: String
)

data class HealthAssessmentResponse(
    val assessmentStatus: String,
    val imageQuality: String,
    val visibleFindings: List<String>,
    val possibleCauses: List<PossibleCause>,
    val confidenceLimitations: String,
    val urgency: String,
    val safeNextSteps: List<String>,
    val whenToContactVet: List<String>,
    val vetReviewRecommended: Boolean
)
