package expo.modules.whatsappshare

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.core.content.FileProvider
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File

/**
 * Sends a file with a message to a customer's WhatsApp chat. expo-sharing can only send a file, without text.
 * Uses the file provider expo-sharing already declares (the app's cache folder).
 */
class WhatsappShareModule : Module() {
  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("WhatsappShare")

    Function("isAvailable") { installed() != null }

    AsyncFunction("send") { fileUri: String, mimeType: String, message: String, phone: String? ->
      val app = installed() ?: throw CodedException("ERR_NO_WHATSAPP", "WhatsApp is not installed on this phone.", null)
      val path = Uri.parse(fileUri).path ?: throw CodedException("ERR_FILE", "The file could not be found.", null)
      // Only what the app put in its own cache.
      val file = File(path).canonicalFile
      if (!file.path.startsWith(context.cacheDir.canonicalPath) || !file.exists()) {
        throw CodedException("ERR_FILE", "The file could not be found.", null)
      }
      val content = FileProvider.getUriForFile(context, context.applicationInfo.packageName + ".SharingFileProvider", file)
      val intent = Intent(Intent.ACTION_SEND).apply {
        setPackage(app)
        type = mimeType
        putExtra(Intent.EXTRA_STREAM, content)
        putExtra(Intent.EXTRA_TEXT, message)
        // Opens the customer's chat; WhatsApp asks whom to send to when the number isn't on it.
        if (!phone.isNullOrBlank()) putExtra("jid", "$phone@s.whatsapp.net")
        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
      }
      context.grantUriPermission(app, content, Intent.FLAG_GRANT_READ_URI_PERMISSION)
      appContext.throwingActivity.startActivity(intent)
    }
  }

  private fun installed(): String? = listOf("com.whatsapp", "com.whatsapp.w4b").firstOrNull {
    context.packageManager.getLaunchIntentForPackage(it) != null
  }
}
