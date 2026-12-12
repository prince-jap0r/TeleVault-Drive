package com.khamarbondhu.poultry.data.remote

import com.khamarbondhu.poultry.BuildConfig
import com.khamarbondhu.poultry.data.model.ApiEnvelope
import com.khamarbondhu.poultry.data.model.ChatRequest
import com.khamarbondhu.poultry.data.model.ChatResponse
import com.khamarbondhu.poultry.data.model.HealthAssessmentRequest
import com.khamarbondhu.poultry.data.model.HealthAssessmentResponse
import okhttp3.OkHttpClient
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.Header
import retrofit2.http.POST
import java.util.concurrent.TimeUnit

interface KhamarApiService {
    @GET("api/v1/health")
    suspend fun health(): ApiEnvelope<Map<String, String>>

    @POST("api/v1/ai/chat")
    suspend fun chat(
        @Header("Authorization") bearerToken: String,
        @Body body: ChatRequest
    ): ApiEnvelope<ChatResponse>

    @POST("api/v1/ai/health-assessment")
    suspend fun assessHealth(
        @Header("Authorization") bearerToken: String,
        @Body body: HealthAssessmentRequest
    ): ApiEnvelope<HealthAssessmentResponse>

    companion object {
        fun create(): KhamarApiService {
            val client = OkHttpClient.Builder()
                .connectTimeout(20, TimeUnit.SECONDS)
                .readTimeout(45, TimeUnit.SECONDS)
                .build()

            return Retrofit.Builder()
                .baseUrl(BuildConfig.API_BASE_URL)
                .client(client)
                .addConverterFactory(GsonConverterFactory.create())
                .build()
                .create(KhamarApiService::class.java)
        }
    }
}
