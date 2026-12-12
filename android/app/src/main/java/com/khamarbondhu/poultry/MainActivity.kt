package com.khamarbondhu.poultry

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import com.khamarbondhu.poultry.ui.screens.KhamarBondhuRoot
import com.khamarbondhu.poultry.ui.theme.KhamarBondhuTheme

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            KhamarBondhuTheme {
                KhamarBondhuRoot()
            }
        }
    }
}
