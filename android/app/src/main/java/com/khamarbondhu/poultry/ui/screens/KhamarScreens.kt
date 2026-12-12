package com.khamarbondhu.poultry.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.khamarbondhu.poultry.domain.IntentSafetyRouter
import com.khamarbondhu.poultry.domain.PoultryCalculator
import com.khamarbondhu.poultry.domain.UrgencyLevel
import com.khamarbondhu.poultry.ui.theme.ErrorRed
import com.khamarbondhu.poultry.ui.theme.WarningAmber

enum class NavTab(val labelBn: String, val labelEn: String) {
    HOME("হোম", "Home"),
    ASSISTANT("AI সহকারী", "AI Chat"),
    SCAN("স্ক্যান", "Scan"),
    FARMS("খামার", "Farms"),
    REPORTS("রিপোর্ট", "Reports")
}

data class LocalFarm(val id: String, val name: String, val type: String, val birds: Int)

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun KhamarBondhuRoot() {
    var selectedTab by remember { mutableStateOf(NavTab.HOME) }
    var isBengali by remember { mutableStateOf(true) }
    val farms = remember {
        mutableStateListOf(
            LocalFarm("f1", "সবুজ পোল্ট্রি খামার", "Broiler", 500)
        )
    }

    Scaffold(
        topBar = {
            TopAppBar(
                title = {
                    Text(
                        text = if (isBengali) "খামার বন্ধু" else "Khamar Bondhu",
                        fontWeight = FontWeight.Bold
                    )
                },
                actions = {
                    OutlinedButton(
                        onClick = { isBengali = !isBengali },
                        modifier = Modifier.padding(end = 8.dp)
                    ) {
                        Text(if (isBengali) "EN" else "বাংলা")
                    }
                }
            )
        },
        bottomBar = {
            NavigationBar {
                NavTab.entries.forEach { tab ->
                    val icon = when (tab) {
                        NavTab.HOME -> Icons.Default.Home
                        NavTab.ASSISTANT -> Icons.Default.Chat
                        NavTab.SCAN -> Icons.Default.CameraAlt
                        NavTab.FARMS -> Icons.Default.Warehouse
                        NavTab.REPORTS -> Icons.Default.Assessment
                    }
                    NavigationBarItem(
                        selected = selectedTab == tab,
                        onClick = { selectedTab = tab },
                        icon = { Icon(icon, contentDescription = tab.labelEn) },
                        label = { Text(if (isBengali) tab.labelBn else tab.labelEn) }
                    )
                }
            }
        }
    ) { padding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
                .padding(horizontal = 16.dp)
        ) {
            when (selectedTab) {
                NavTab.HOME -> DashboardScreen(isBengali, farms) { selectedTab = it }
                NavTab.ASSISTANT -> AiAssistantScreen(isBengali)
                NavTab.SCAN -> DiseaseScannerScreen(isBengali)
                NavTab.FARMS -> FarmsScreen(isBengali, farms)
                NavTab.REPORTS -> ReportsAndFeedScreen(isBengali)
            }
        }
    }
}

@Composable
fun DashboardScreen(
    isBn: Boolean,
    farms: List<LocalFarm>,
    onNavigate: (NavTab) -> Unit
) {
    val totalBirds = farms.sumOf { it.birds }
    LazyColumn(
        verticalArrangement = Arrangement.spacedBy(12.dp),
        contentPadding = PaddingValues(vertical = 12.dp)
    ) {
        item {
            OutlinedCard(shape = RoundedCornerShape(16.dp)) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text(
                        text = if (isBn) "আজকের খামার সারসংক্ষেপ" else "Today's Farm Summary",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.SemiBold
                    )
                    Text(
                        text = if (isBn) "মোট পাখি: $totalBirds টি" else "Total Birds: $totalBirds",
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        text = if (isBn) "দৈনিক খাবার ও মৃত্যু: তথ্য যোগ করুন" else "Daily feed & mortality: Add data",
                        style = MaterialTheme.typography.bodyMedium,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            }
        }
        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedButton(
                    onClick = { onNavigate(NavTab.SCAN) },
                    modifier = Modifier.weight(1f).heightIn(min = 48.dp)
                ) {
                    Text(if (isBn) "রোগ পরীক্ষা" else "Disease Scan")
                }
                Button(
                    onClick = { onNavigate(NavTab.ASSISTANT) },
                    modifier = Modifier.weight(1f).heightIn(min = 48.dp)
                ) {
                    Text(if (isBn) "AI-কে প্রশ্ন" else "Ask AI")
                }
            }
        }
        item {
            OutlinedCard(
                shape = RoundedCornerShape(16.dp),
                border = BorderStroke(1.dp, WarningAmber)
            ) {
                Row(
                    Modifier.padding(16.dp),
                    verticalAlignment = Alignment.Top,
                    horizontalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Icon(Icons.Default.Warning, contentDescription = null, tint = WarningAmber)
                    Text(
                        text = if (isBn)
                            "সতর্কতা: খামার বন্ধু একটি সিদ্ধান্ত-সহায়ক অ্যাপ, নিবন্ধিত ভেটেরিনারি ডাক্তারের বিকল্প নয়।"
                        else
                            "Disclaimer: Decision-support only, not a replacement for a licensed veterinarian.",
                        style = MaterialTheme.typography.bodyMedium
                    )
                }
            }
        }
    }
}

@Composable
fun AiAssistantScreen(isBn: Boolean) {
    var query by remember { mutableStateOf("") }
    val messages = remember { mutableStateListOf<Pair<String, String>>() }

    Column(Modifier.fillMaxSize().padding(vertical = 12.dp)) {
        Text(
            text = if (isBn) "বাংলা AI পোল্ট্রি সহকারী (ভয়েস থেকে ছবি তৈরি হয় না)" else "Bengali AI Assistant",
            style = MaterialTheme.typography.titleMedium,
            fontWeight = FontWeight.SemiBold
        )
        Spacer(Modifier.height(8.dp))
        LazyColumn(
            modifier = Modifier.weight(1f),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            items(messages) { (role, text) ->
                OutlinedCard(shape = RoundedCornerShape(16.dp)) {
                    Column(Modifier.padding(12.dp)) {
                        Text(role, style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold)
                        Spacer(Modifier.height(4.dp))
                        Text(text, style = MaterialTheme.typography.bodyMedium)
                    }
                }
            }
        }
        Row(
            Modifier.fillMaxWidth().padding(top = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            OutlinedTextField(
                value = query,
                onValueChange = { query = it },
                modifier = Modifier.weight(1f),
                placeholder = { Text(if (isBn) "প্রশ্ন লিখুন..." else "Ask a question...") }
            )
            Button(
                onClick = {
                    val trimmed = query.trim()
                    if (trimmed.isNotEmpty()) {
                        val decision = IntentSafetyRouter.route(trimmed, isVoiceTranscript = false, hasUploadedImage = false)
                        messages.add((if (isBn) "আপনি" else "You") to trimmed)
                        val reply = if (decision.urgency == UrgencyLevel.EMERGENCY) {
                            if (isBn) "জরুরি সতর্কতা: দ্রুত ভেটেরিনারিয়ানের সাথে যোগাযোগ করুন এবং আক্রান্ত পাখি আলাদা রাখুন।"
                            else "URGENT: Contact a veterinarian immediately and isolate affected birds."
                        } else {
                            if (isBn) "প্রাথমিক পরামর্শ (${decision.intent}): সার্ভার API সংযোগের পর পূর্ণ বিশ্লেষণ পাওয়া যাবে।"
                            else "Preliminary routing (${decision.intent}): Connect backend endpoint for live Gemini guidance."
                        }
                        messages.add((if (isBn) "খামার বন্ধু" else "Assistant") to reply)
                        query = ""
                    }
                },
                modifier = Modifier.heightIn(min = 48.dp)
            ) {
                Icon(Icons.Default.Send, contentDescription = "Send")
            }
        }
    }
}

@Composable
fun DiseaseScannerScreen(isBn: Boolean) {
    var consentChecked by remember { mutableStateOf(false) }
    var symptomNote by remember { mutableStateOf("") }
    var resultText by remember { mutableStateOf<String?>(null) }

    LazyColumn(
        verticalArrangement = Arrangement.spacedBy(12.dp),
        contentPadding = PaddingValues(vertical = 12.dp)
    ) {
        item {
            OutlinedCard(
                shape = RoundedCornerShape(16.dp),
                border = BorderStroke(1.dp, ErrorRed)
            ) {
                Column(Modifier.padding(16.dp)) {
                    Text(
                        text = if (isBn) "প্রাথমিক পর্যবেক্ষণ — নিশ্চিত রোগ নির্ণয় নয়" else "Preliminary Observation — Not a Confirmed Diagnosis",
                        color = ErrorRed,
                        fontWeight = FontWeight.Bold
                    )
                    Spacer(Modifier.height(4.dp))
                    Text(
                        text = if (isBn) "স্পষ্ট আলোতে পায়খানা, চোখ বা পাখির ছবি তুলুন। কখনোই পাখিকে কষ্ট দেবেন না।"
                        else "Capture clear photos in natural light without distressing birds.",
                        style = MaterialTheme.typography.bodyMedium
                    )
                }
            }
        }
        item {
            OutlinedTextField(
                value = symptomNote,
                onValueChange = { symptomNote = it },
                label = { Text(if (isBn) "লক্ষণ ও বয়স লিখুন" else "Describe symptoms & age") },
                modifier = Modifier.fillMaxWidth()
            )
        }
        item {
            Row(verticalAlignment = Alignment.CenterVertically) {
                Checkbox(checked = consentChecked, onCheckedChange = { consentChecked = it })
                Text(
                    text = if (isBn) "আমি বুঝেছি এটি শুধুমাত্র প্রাথমিক পর্যবেক্ষণের জন্য।"
                    else "I consent to preliminary AI observation only.",
                    style = MaterialTheme.typography.bodySmall
                )
            }
        }
        item {
            Button(
                onClick = {
                    val decision = IntentSafetyRouter.route(symptomNote, isVoiceTranscript = false, hasUploadedImage = true)
                    resultText = if (decision.urgency == UrgencyLevel.EMERGENCY) {
                        if (isBn) "জরুরি: অবিলম্বে ভেটেরিনারি ডাক্তার দেখান।" else "EMERGENCY: Contact a vet immediately."
                    } else {
                        if (isBn) "প্রাথমিক পর্যবেক্ষণ প্রস্তুত। নিশ্চিত হওয়ার জন্য ল্যাব ও ভেটের পরামর্শ নিন।"
                        else "Preliminary assessment queued. Confirm with a local veterinarian."
                    }
                },
                enabled = consentChecked && symptomNote.isNotBlank(),
                modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)
            ) {
                Text(if (isBn) "প্রাথমিক মূল্যায়ন করুন" else "Run Preliminary Assessment")
            }
        }
        if (resultText != null) {
            item {
                OutlinedCard(shape = RoundedCornerShape(16.dp)) {
                    Text(resultText!!, modifier = Modifier.padding(16.dp))
                }
            }
        }
    }
}

@Composable
fun FarmsScreen(isBn: Boolean, farms: MutableList<LocalFarm>) {
    var newName by remember { mutableStateOf("") }
    var newCount by remember { mutableStateOf("500") }

    LazyColumn(
        verticalArrangement = Arrangement.spacedBy(12.dp),
        contentPadding = PaddingValues(vertical = 12.dp)
    ) {
        item {
            Text(
                text = if (isBn) "খামার ও ঝাঁক তালিকা" else "Farms & Flocks",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.SemiBold
            )
        }
        items(farms, key = { it.id }) { farm ->
            OutlinedCard(shape = RoundedCornerShape(16.dp)) {
                Row(
                    Modifier.fillMaxWidth().padding(16.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text(farm.name, fontWeight = FontWeight.SemiBold)
                        Text("${farm.type} · ${farm.birds} birds", style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
        }
        item {
            OutlinedTextField(
                value = newName,
                onValueChange = { newName = it },
                label = { Text(if (isBn) "নতুন খামারের নাম" else "New Farm Name") },
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(8.dp))
            OutlinedTextField(
                value = newCount,
                onValueChange = { newCount = it },
                label = { Text(if (isBn) "পাখির সংখ্যা" else "Bird Count") },
                modifier = Modifier.fillMaxWidth()
            )
            Spacer(Modifier.height(8.dp))
            Button(
                onClick = {
                    val count = newCount.toIntOrNull() ?: 0
                    if (newName.isNotBlank() && count > 0) {
                        farms.add(LocalFarm("f_${farms.size + 1}", newName.trim(), "Broiler", count))
                        newName = ""
                    }
                },
                modifier = Modifier.fillMaxWidth().heightIn(min = 48.dp)
            ) {
                Text(if (isBn) "খামার যোগ করুন" else "Add Farm")
            }
        }
    }
}

@Composable
fun ReportsAndFeedScreen(isBn: Boolean) {
    var birdsInput by remember { mutableStateOf("500") }
    var ageInput by remember { mutableStateOf("18") }
    var priceInput by remember { mutableStateOf("68") }

    val calc = PoultryCalculator.calculateFeedPlan(
        purpose = "broiler",
        ageDays = ageInput.toIntOrNull() ?: 0,
        birdCount = birdsInput.toIntOrNull() ?: 0,
        periodDays = 7,
        pricePerKgBdt = priceInput.toDoubleOrNull() ?: 0.0
    )

    LazyColumn(
        verticalArrangement = Arrangement.spacedBy(12.dp),
        contentPadding = PaddingValues(vertical = 12.dp)
    ) {
        item {
            Text(
                text = if (isBn) "খাবার ও পুষ্টি প্ল্যানার (নির্দেশিকা)" else "Feed & Nutrition Planner",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.SemiBold
            )
        }
        item {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                OutlinedTextField(
                    value = birdsInput,
                    onValueChange = { birdsInput = it },
                    label = { Text(if (isBn) "পাখি" else "Birds") },
                    modifier = Modifier.weight(1f)
                )
                OutlinedTextField(
                    value = ageInput,
                    onValueChange = { ageInput = it },
                    label = { Text(if (isBn) "বয়স (দিন)" else "Age (d)") },
                    modifier = Modifier.weight(1f)
                )
                OutlinedTextField(
                    value = priceInput,
                    onValueChange = { priceInput = it },
                    label = { Text(if (isBn) "৳/কেজি" else "BDT/kg") },
                    modifier = Modifier.weight(1f)
                )
            }
        }
        if (calc.valid) {
            item {
                OutlinedCard(shape = RoundedCornerShape(16.dp)) {
                    Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("Stage: ${calc.stage} · ${calc.dailyPerBirdGrams} g/bird/day", fontWeight = FontWeight.Bold)
                        Text(if (isBn) "দৈনিক মোট: ${calc.dailyTotalKg} কেজি | ৭ দিনে: ${calc.periodTotalKg} কেজি" else "Daily: ${calc.dailyTotalKg} kg | 7d: ${calc.periodTotalKg} kg")
                        Text(if (isBn) "আনুমানিক খরচ: ৳ ${calc.estimatedCostMinor / 100}" else "Estimated cost: BDT ${calc.estimatedCostMinor / 100}")
                        Text(calc.basis, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                    }
                }
            }
        }
    }
}
