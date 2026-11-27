'use server'

import { createAdminClient } from '@/utils/supabase/admin'
import { GoogleGenAI } from '@google/genai'
import crypto from 'crypto'

const MODEL_NAME = 'gemini-2.5-flash'
const FALLBACK_MODEL_NAME = 'gemini-2.5-flash-lite'
const OCR_CACHE_VERSION = 'v2'

function getAiClient() {
  const apiKey = process.env.GEMINI_API_KEY
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured')
  }
  return new GoogleGenAI({ apiKey })
}

const FRONT_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    is_government_id: { type: 'BOOLEAN' },
    rejection_reason: { type: 'STRING' },
    full_name: { type: 'STRING' },
    date_of_birth: { type: 'STRING' },
    id_number: { type: 'STRING' },
    id_type: { type: 'STRING' },
    address: { type: 'STRING' },
    gender: { type: 'STRING' },
    expiry_date: { type: 'STRING' },
    confidence: {
      type: 'OBJECT',
      properties: {
        overall: { type: 'STRING' },
        notes: { type: 'STRING' }
      },
      required: ['overall']
    }
  },
  required: ['is_government_id']
}

const BACK_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    is_government_id: { type: 'BOOLEAN' },
    confidence: { type: 'NUMBER' },
    suspicious: { type: 'BOOLEAN' },
    reason: { type: 'STRING' },
    address: { type: 'STRING' },
    raw_ocr_text_back: { type: 'STRING' }
  },
  required: ['is_government_id', 'confidence', 'suspicious', 'address']
}

const REGISTER_RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    guests: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          guest_name: { type: 'STRING' },
          mobile_number: { type: 'STRING' },
          id_type: { type: 'STRING' },
          id_number: { type: 'STRING' },
          checkin_date: { type: 'STRING' },
          checkout_date: { type: 'STRING' },
          confidence: { type: 'STRING' },
          uncertain_fields: {
            type: 'ARRAY',
            items: { type: 'STRING' }
          }
        },
        required: ['guest_name', 'id_type', 'checkin_date']
      }
    }
  },
  required: ['guests']
}

function safeJsonParse(str: string): any {
  let cleanStr = str.replace(/^```json/gi, '').replace(/```$/g, '').trim()
  const firstBrace = cleanStr.indexOf('{')
  const lastBrace = cleanStr.lastIndexOf('}')
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    const firstBracket = cleanStr.indexOf('[')
    const lastBracket = cleanStr.lastIndexOf(']')
    if (firstBracket !== -1 && lastBracket !== -1 && lastBracket > firstBracket) {
      cleanStr = cleanStr.substring(firstBracket, lastBracket + 1)
    } else {
      throw new Error('No JSON object or array found')
    }
  } else {
    cleanStr = cleanStr.substring(firstBrace, lastBrace + 1)
  }

  try {
    return JSON.parse(cleanStr)
  } catch (e) {
    try {
      const sanitized = cleanStr.replace(/"([^"\\]|\\.)*"/g, (match) => {
        return match
          .replace(/\n/g, '\\n')
          .replace(/\r/g, '\\r')
          .replace(/\t/g, '\\t')
      })
      return JSON.parse(sanitized)
    } catch (e2) {
      throw e2
    }
  }
}

// Global map for in-flight requests to deduplicate concurrent uploads of identical files
const inFlightRequests = new Map<string, Promise<any>>();

async function getCachedOcr(imageHash: string): Promise<any | null> {
  try {
    const supabaseAdmin = createAdminClient()
    const { data, error } = await supabaseAdmin
      .from('ocr_cache')
      .select('ocr_json')
      .eq('image_hash', imageHash)
      .maybeSingle()

    if (error) {
      console.error('[CACHE-DB] Error querying OCR cache:', error)
      return null
    }
    
    if (data) {
      console.log(`[CACHE-DB] Cache HIT for image hash: ${imageHash}`)
      return data.ocr_json
    }
  } catch (e) {
    console.error('[CACHE-DB] Failed to query cache:', e)
  }
  return null
}

async function saveCachedOcr(imageHash: string, ocrJson: any, docType: string): Promise<void> {
  try {
    const supabaseAdmin = createAdminClient()
    const { error } = await supabaseAdmin
      .from('ocr_cache')
      .upsert(
        [{
          image_hash: imageHash,
          ocr_json: ocrJson,
          document_type: docType
        }],
        { onConflict: 'image_hash' }
      )

    if (error) {
      console.error('[CACHE-DB] Error saving to OCR cache:', error)
    } else {
      console.log(`[CACHE-DB] Cache SAVED for image hash: ${imageHash}`)
    }
  } catch (e) {
    console.error('[CACHE-DB] Failed to save cache:', e)
  }
}

const OCR_PROMPT = `
You are a strict government ID verification engine. Your FIRST task is to determine whether the uploaded image is a genuine, government-issued identity document. You must REJECT any image that is not a government ID.

STEP 1 — DOCUMENT CLASSIFICATION (mandatory, do this first):
Examine the image carefully. A valid government ID must:
- Be an official identity document issued by a government authority.
- Contain at least TWO of: a person's name, a unique ID number, a date of birth or expiry, and an official emblem/logo.
- Be one of these accepted types: Aadhaar Card, PAN Card, Passport, Voter ID / EPIC Card, Driving Licence.

REJECT the image (set is_government_id: false) if it is any of the following:
- A selfie, portrait, or photo of a person without an ID document.
- A random photograph (nature, objects, food, buildings, etc.).
- A screenshot of a website, app, or digital content.
- A business card, loyalty card, gym card, or any non-government card.
- A receipt, invoice, bill, or any financial document.
- A bank statement, utility bill, or address proof only (without photo ID).
- A blank image, solid colour, or image with no readable text.
- Anything that does not look like an official government-issued photo ID.

STEP 2 — EXTRACTION (only if STEP 1 passes):
If and only if the image IS a government ID, extract the following fields using these strict rules (if the card is rotated 90°, 180°, or 270°, mentally orient it upright before reading every digit and letter):
- full_name: Extract the full name of the person. Do not miss it.
- id_number: Extract the unique ID number. For Aadhaar cards, extract ONLY the 12-digit Aadhaar number (printed in 3 groups of 4 digits, e.g. '5929 8722 3922'). NEVER extract the 16-digit VID (Virtual ID labeled 'VID : XXXX XXXX XXXX XXXX'), enrolment number, mobile number, or PIN code as id_number. If it is a masked Aadhaar card (e.g. showing 'xxxx xxxx 1234' or 'XXXX-XXXX-5678'), extract it exactly as printed. If the number is partially blacked out or masked, extract the visible last 4 digits (e.g., 'XXXX-XXXX-1234' or '1234'). If it cannot be read at all, return null.
- date_of_birth: Extract the date of birth (DOB) or year of birth (YOB) (e.g. 'DD/MM/YYYY' or 'YYYY').
- address: Extract the full address if present (this is usually on the back side of the card). Look for labels like 'Address', 'S/O', 'D/O', 'W/O', 'C/O'.
- gender: Extract the gender (Male/Female/Transgender). Look for labels like 'Gender', 'Sex', 'MALE', 'FEMALE', 'M/F', or symbols.
- expiry_date: Extract the expiry date of the document if present.

JSON Output structure:
{
  "is_government_id": true,
  "rejection_reason": null,
  "full_name": "",
  "date_of_birth": "",
  "id_number": "",
  "id_type": "Aadhaar | PAN | Passport | Voter ID | Driving Licence",
  "address": "",
  "gender": "",
  "expiry_date": "",
  "confidence": {
    "overall": "high | medium | low",
    "notes": "any field-level uncertainty notes here"
  }
}

If the image is NOT a government ID, return ONLY this JSON and nothing else:
{
  "is_government_id": false,
  "rejection_reason": "<one sentence describing why this image was rejected, e.g. 'This appears to be a selfie, not a government ID.' or 'This is a random photograph, not an identity document.'"
}

FALLBACK BEHAVIOR (only when is_government_id is true):
- If a field cannot be read at all: use null.
- If text is partially readable: extract the readable portion and add "[partial]" suffix.
- If you are guessing: add "[inferred]" suffix to that field's value.

Return ONLY the JSON. No explanations, no preamble, no markdown.
`

const SYSTEM_PROMPT = OCR_PROMPT

const BACK_SYSTEM_PROMPT = `
You are an expert Government ID verification OCR system.
Analyze the back side of the provided Indian or International Government ID image (e.g. Aadhaar back with address/QR code, Driving Licence back with validity/address, Voter ID back with address, or Passport page).
If the image is rotated 90°, 180°, or 270°, mentally orient it upright before reading all text and digits carefully.
Extract the information strictly in JSON format.

ABSOLUTE RULES:
1. "is_government_id": MUST be true ONLY IF the image is genuinely the back side of an official government-issued ID document (e.g. Aadhaar back with address and QR code, Driving Licence back, Voter ID back, Passport page).
2. If the image is NOT a government ID (for example: a restaurant menu, food photo, recipe, bill, invoice, receipt, selfie, meme, random photograph, furniture, animal, or general non-ID document), you MUST set "is_government_id": false.
3. If "is_government_id" is false, provide a clear "rejection_reason" explaining what the image actually is (e.g. "This appears to be a restaurant menu/receipt, not the back of a government ID.").
4. Identify "id_type": "Aadhaar" | "PAN" | "Passport" | "Voter ID" | "Driving Licence" | "UNKNOWN".
5. Extract "address": the complete residential address printed on the back in English (or transliterated if only regional script). If no address exists, use "".
6. Extract "id_number": ONLY if the primary document ID number is clearly printed and legible on the back side:
   - For Aadhaar back: extract ONLY the 12-digit Aadhaar number (3 groups of 4 digits, or masked like 'XXXX XXXX 1234').
   - NEVER put a 16-digit VID (Virtual ID labeled 'VID : ...'), a 6-digit postal PIN code, the UIDAI helpline ('1947'), a phone number, or an enrolment/serial number into "id_number".
   - If NO primary ID number is printed on the back side or the digits are obscured/unreadable, return "" (empty string). Do NOT guess or fabricate digits.
7. Guidelines for digital and physical cards:
   - Cropped digital cards, screenshots from official apps (DigiLocker, mAadhaar) are completely valid (set is_government_id: true).
   - Laminated physical cards photographed under ambient light are completely valid.
   - For passports, visa stickers, immigration stamps, or back pages are valid travel documents (set is_government_id: true). If no residential address is present on the passport page, return "" for address.
8. Keep "raw_ocr_text_back" concise (English key text only: address + ID number if present, max 250 characters — do NOT copy long bilingual UIDAI disclaimers).

Return STRICTLY this JSON structure and nothing else (no markdown fences, just raw JSON):
{
  "is_government_id": boolean,
  "rejection_reason": string | null,
  "id_type": string,
  "id_number": string,
  "address": string,
  "confidence": number,
  "suspicious": boolean,
  "reason": string,
  "raw_ocr_text_back": string
}

Calculate confidence score (0.0 to 1.0) based on how clear and readable the text is.
If a field cannot be read, use empty string "".
`

// Helper functions for cleaning and mapping OCR fields
function cleanFieldValue(val: string | null | undefined): string {
  if (!val) return ''
  return val.replace(/\[\s*(inferred|partial)\s*\]/gi, '').trim()
}

function mapIdType(idType: string | null | undefined): string {
  if (!idType) return 'UNKNOWN'
  const normalized = idType.toLowerCase().replace(/[\s_]/g, '')
  if (normalized.includes('aadhaar')) return 'AADHAAR'
  if (normalized.includes('pan')) return 'PAN'
  if (normalized.includes('passport')) return 'PASSPORT'
  if (normalized.includes('voterid') || normalized.includes('voter')) return 'VOTER_ID'
  if (normalized.includes('drivinglicence') || normalized.includes('drivinglicense') || normalized.includes('driving')) return 'DRIVING_LICENSE'
  return 'UNKNOWN'
}

function mapConfidenceToNumeric(overall: string | null | undefined): number {
  if (!overall) return 0.50
  const normalized = overall.toLowerCase().trim()
  if (normalized === 'high') return 0.90
  if (normalized === 'medium') return 0.70
  if (normalized === 'low') return 0.35
  return 0.50
}

// ─── Helper: upload a file to Supabase storage and return public URL ───────────
async function uploadToStorage(file: File, folder: string): Promise<string | null> {
  const supabaseAdmin = createAdminClient()
  const fileExt = file.name.split('.').pop() || 'jpg'
  const randomStr = Math.random().toString(36).substring(2, 7)
  const fileName = `${folder}/${Date.now()}-${randomStr}.${fileExt}`

  const { error } = await supabaseAdmin.storage
    .from('property_images')
    .upload(fileName, file, { contentType: file.type, cacheControl: '3600' })

  if (error) {
    console.error('[STORAGE] Upload failed:', error)
    return null
  }

  const { data } = supabaseAdmin.storage.from('property_images').getPublicUrl(fileName)
  return data.publicUrl
}

// ─── Helper: Retry wrapper for Gemini API with model fallbacks to prevent failures ────────
async function generateContentWithRetry(contents: any, maxRetries = 3) {
  const ai = getAiClient()
  const modelsToTry = [
    MODEL_NAME,
    FALLBACK_MODEL_NAME
  ];

  let lastError: any = null;

  for (const model of modelsToTry) {
    const attemptsForModel = model === MODEL_NAME ? maxRetries : 2;
    for (let i = 0; i < attemptsForModel; i++) {
      try {
        console.log(`[GEMINI] Attempting content generation with model: ${model} (attempt ${i + 1}/${attemptsForModel})...`)
        const generatePromise = ai.models.generateContent({
          ...contents,
          model: model
        });
        
        // Timeout after 25 seconds
        let timeoutId: any;
        const timeoutPromise = new Promise((_, reject) => {
          timeoutId = setTimeout(() => reject(new Error('AI_TIMEOUT')), 25000);
        });
        
        let response: any;
        try {
          response = await Promise.race([generatePromise, timeoutPromise]);
          clearTimeout(timeoutId);
        } catch (err) {
          clearTimeout(timeoutId);
          throw err;
        }
        
        // Log token usage!
        if (response?.usageMetadata) {
          const usage = response.usageMetadata;
          console.log(`[GEMINI-USAGE] Model: ${model}. Input Tokens: ${usage.promptTokenCount}, Output Tokens: ${usage.candidatesTokenCount}, Total: ${usage.totalTokenCount}`);
        }
        
        return response;
      } catch (error: any) {
        lastError = error;
        const errMsg = error?.message || String(error);
        const errLower = errMsg.toLowerCase();
        console.warn(`[GEMINI] Model ${model} attempt ${i + 1} failed:`, errMsg);

        // Determine if we should retry this error
        const isRateLimit = errMsg.includes('429') || errLower.includes('toomanyrequests') || errLower.includes('quota') || errLower.includes('resource_exhausted');
        const isServerError = errMsg.includes('500') || errMsg.includes('502') || errMsg.includes('503') || errMsg.includes('504') || errLower.includes('unavailable') || errLower.includes('overloaded');
        const isNetworkError = errLower.includes('etimedout') || errLower.includes('econnreset') || errLower.includes('fetch failed');
        const isTimeout = errMsg === 'AI_TIMEOUT';

        const shouldRetry = isRateLimit || isServerError || isNetworkError || isTimeout;
        if (!shouldRetry) {
          console.log(`[GEMINI] Non-retryable error: ${errMsg}. Proceeding to next model.`);
          break;
        }

        // Wait with exponential backoff before retrying
        if (i < attemptsForModel - 1) {
          const delay = 800 * Math.pow(2, i);
          console.log(`[GEMINI] Retryable error. Waiting ${delay}ms before next attempt.`);
          await new Promise(res => setTimeout(res, delay));
        }
      }
    }
  }

  throw lastError || new Error('All Gemini models failed');
}

// ─── Helper: Sanitize extracted ID number for reliable front/back comparison ───
function extractComparableIdDigits(rawNum: string | null | undefined, docType: string): { digits: string; isFullAadhaar: boolean } | null {
  if (!rawNum) return null
  const cleaned = cleanFieldValue(rawNum).trim().replace(/[\s-]/g, '')
  if (!cleaned || cleaned.toUpperCase() === 'PENDING_REVIEW') return null

  const digits = cleaned.replace(/\D/g, '')
  if (!digits) return null

  if (docType === 'AADHAAR') {
    // Reject non-Aadhaar numbers commonly printed on Aadhaar cards:
    // - 16-digit VID (Virtual ID)
    // - 6-digit postal PIN code
    // - 4-digit UIDAI helpline 1947
    // - 10-digit phone numbers / 14-digit enrolment IDs
    if (digits.length === 16) return null
    if (digits.length === 6 || digits.length === 10 || digits.length === 14) return null
    if (digits === '1947') return null

    if (digits.length === 12) {
      return { digits, isFullAadhaar: true }
    }
    // Masked Aadhaar (e.g. XXXX-XXXX-1234 or last 4 digits)
    const isMasked = /^[xX*\d]{12}$/.test(cleaned) && /[xX*]/.test(cleaned) && digits.length >= 4
    if (isMasked || digits.length === 4) {
      return { digits: digits.slice(-4), isFullAadhaar: false }
    }
    return null
  }

  return { digits, isFullAadhaar: false }
}

// ─── Helper: 1-shot side-by-side verification ONLY when single-image OCR numbers disagree ───
async function verifyFrontBackPairMatch(
  frontImageUrl: string,
  backFileBuffer: Buffer,
  backMimeType: string,
  docType: string
): Promise<{
  checked: boolean
  numbersMatch: boolean
  backHasIdNumber: boolean
  verifiedFrontNumber: string
  verifiedBackNumber: string
  reason: string
}> {
  try {
    const frontRes = await fetch(frontImageUrl, { cache: 'no-store' })
    if (!frontRes.ok) {
      return { checked: false, numbersMatch: false, backHasIdNumber: true, verifiedFrontNumber: '', verifiedBackNumber: '', reason: 'Could not load front image for comparison.' }
    }
    const frontBuffer = Buffer.from(await frontRes.arrayBuffer())
    const frontMime = frontRes.headers.get('content-type') || 'image/jpeg'

    const pairPrompt = `
You are a strict Government ID verification engine comparing TWO images:
- Image 1 is the FRONT side of a ${docType} government ID.
- Image 2 is the BACK side of a government ID.

Carefully inspect BOTH images (mentally rotate 90°, 180°, or 270° if sideways/upside-down) and read the primary ID number on each side digit-by-digit.

CRITICAL RULES:
1. For Aadhaar cards: read ONLY the 12-digit Aadhaar number (3 groups of 4 digits, or masked XXXX XXXX 1234).
   STRICTLY IGNORE the 16-digit VID (labeled 'VID : ...'), 6-digit PIN codes, UIDAI helpline '1947', phone numbers, and enrolment numbers.
2. If the BACK side (Image 2) does NOT have a primary ID number printed on it (or it is completely absent/obscured), set "back_has_id_number": false and "back_id_number": "".
3. If BOTH sides show an ID number, compare every visible digit carefully (accounting for masked XXXX prefixes). Set "numbers_match": true ONLY IF they are genuinely the EXACT same ID number. If even one visible digit is genuinely different on the two physical cards, set "numbers_match": false.

Return ONLY valid JSON:
{
  "front_id_number": "exact number from Image 1 or empty string",
  "back_id_number": "exact number from Image 2 or empty string",
  "back_has_id_number": boolean,
  "numbers_match": boolean,
  "reason": "brief explanation"
}
`

    const response = await generateContentWithRetry({
      contents: [
        {
          role: 'user',
          parts: [
            { text: 'Image 1 (Front Side):' },
            { inlineData: { data: frontBuffer.toString('base64'), mimeType: frontMime } },
            { text: 'Image 2 (Back Side):' },
            { inlineData: { data: backFileBuffer.toString('base64'), mimeType: backMimeType || 'image/jpeg' } }
          ]
        }
      ],
      config: {
        systemInstruction: pairPrompt,
        temperature: 0.0,
        responseMimeType: 'application/json',
        maxOutputTokens: 1024,
        thinkingConfig: { thinkingBudget: 0 }
      }
    }, 2)

    const parsed = safeJsonParse(response?.text || '{}')
    return {
      checked: true,
      numbersMatch: parsed?.numbers_match === true,
      backHasIdNumber: parsed?.back_has_id_number !== false,
      verifiedFrontNumber: cleanFieldValue(parsed?.front_id_number),
      verifiedBackNumber: cleanFieldValue(parsed?.back_id_number),
      reason: parsed?.reason || ''
    }
  } catch (err: any) {
    console.warn('[VERIFY-PAIR] Side-by-side cross-check failed:', err?.message || err)
    return { checked: false, numbersMatch: false, backHasIdNumber: true, verifiedFrontNumber: '', verifiedBackNumber: '', reason: 'Cross-check unavailable' }
  }
}

// ─── Action 1: Upload FRONT ID → run OCR → create guest_identity record ────────
export async function uploadAndVerifyFront(formData: FormData) {
  console.log('[VERIFY-FRONT] Starting front ID verification...')

  try {
    const file = formData.get('image') as File
    if (!file || file.size === 0) return { success: false, error: 'No image provided.' }

    // Calculate SHA-256 hash of image file (namespaced by version + side to prevent cache collisions)
    const arrayBuffer = await file.arrayBuffer()
    const fileBuffer = Buffer.from(arrayBuffer)
    const rawHash = crypto.createHash('sha256').update(fileBuffer).digest('hex')
    const imageHash = `${OCR_CACHE_VERSION}:front:${rawHash}`
    console.log(`[VERIFY-FRONT] File size: ${fileBuffer.length} bytes, CacheKey: ${imageHash}`)

    // 1. Check persistent cache
    const cachedResult = await getCachedOcr(imageHash)

    // 2. Upload front image to storage (we always do this so we have the public URL)
    const imageUrl = await uploadToStorage(file, 'temp_verification')
    if (!imageUrl) return { success: false, error: 'Failed to upload front image.' }

    let result: any = null
    let aiResponseText = '{}'
    let aiUnavailableError = ''
    let isFromCache = false

    if (cachedResult) {
      result = cachedResult
      aiResponseText = JSON.stringify(cachedResult)
      isFromCache = true
      console.log('[VERIFY-FRONT] Using cached OCR result.')
    } else {
      console.log('[VERIFY-FRONT] Cache MISS. Calling Gemini AI...')
      // Request deduplication
      let activePromise = inFlightRequests.get(imageHash)
      if (!activePromise) {
        activePromise = (async () => {
          const base64Data = fileBuffer.toString('base64')
          const response = await generateContentWithRetry({
            contents: [
              {
                role: 'user',
                parts: [{ inlineData: { data: base64Data, mimeType: file.type || 'image/jpeg' } }]
              }
            ],
            config: {
              systemInstruction: SYSTEM_PROMPT,
              temperature: 0.0,
              responseMimeType: 'application/json',
              maxOutputTokens: 2048,
              thinkingConfig: { thinkingBudget: 0 }
            }
          });
          return response?.text || '{}';
        })();

        inFlightRequests.set(imageHash, activePromise)
        activePromise.finally(() => inFlightRequests.delete(imageHash))
      } else {
        console.log('[VERIFY-FRONT] Coalescing identical concurrent request...')
      }

      try {
        aiResponseText = await activePromise
      } catch (aiError: any) {
        console.error('[VERIFY-FRONT] AI call failed:', aiError)
        if (aiError.message === 'AI_TIMEOUT') {
          aiUnavailableError = 'Scanning timed out. Please try again with a clearer, well-lit image.'
        } else {
          aiUnavailableError = `AI Error: ${aiError.message || String(aiError)}`
        }
      }
    }

    // 3. Parse JSON
    let resultParsed: any = {}
    let parseFailed = false
    
    if (aiUnavailableError) {
      // Bypassed or failed: Save to guest_identity directly as MANUAL_REVIEW
      const status = 'MANUAL_REVIEW'
      const finalReason = `AI Offline: ${aiUnavailableError}. Saved for manual review.`;

      const supabaseAdmin = createAdminClient()
      const identityRecord = {
        document_type: 'UNKNOWN',
        document_number: 'PENDING_REVIEW',
        full_name: 'Guest (Manual Review)',
        date_of_birth: '01/01/1990',
        document_confidence: 0,
        is_verified: true,
        verification_status: status,
        document_image_url: imageUrl,    // front image
        back_image_url: null,
        raw_ocr_text: '',
        ocr_json: {},
        verification_reason: finalReason
      }

      console.log(`[VERIFY-FRONT] Bypassed/Failed. Saving for manual review. Status: ${status}`)
      const { data: inserted, error: dbError } = await supabaseAdmin
        .from('guest_identity')
        .insert([identityRecord])
        .select('id, verification_status')
        .single()

      if (dbError) {
        console.error('[VERIFY-FRONT] DB Insert failed:', dbError)
        return { success: false, error: 'Database error while saving identity.' }
      }

      return {
        success: true,
        guest_identity_id: inserted.id,
        status: inserted.verification_status,
        reason: finalReason
      }
    } else if (isFromCache) {
      resultParsed = result
    } else {
      try {
        resultParsed = safeJsonParse(aiResponseText)
      } catch (fallbackErr) {
        parseFailed = true
        resultParsed = { 
          is_government_id: false, 
          document_type: 'UNKNOWN', 
          confidence: 0, 
          suspicious: false, 
          reason: 'AI could not format data correctly. Manual review required.', 
          raw_ocr_text: aiResponseText 
        }
      }

      // Save to cache if it was newly fetched and parsed successfully
      if (!parseFailed && resultParsed && resultParsed.is_government_id !== false) {
        await saveCachedOcr(imageHash, resultParsed, resultParsed.id_type || 'UNKNOWN')
      }
    }

    result = resultParsed

    // 3.5 Normalize and map the fields if parsing succeeded
    let normalizedResult: any = {}
    if (parseFailed) {
      normalizedResult = result
    } else {
      // If the AI explicitly flagged is_government_id: false, propagate that immediately
      if (result.is_government_id === false) {
        normalizedResult = {
          is_government_id: false,
          rejection_reason: result.rejection_reason || null,
          document_type: 'UNKNOWN',
          document_number: '',
          full_name: '',
          date_of_birth: '',
          confidence: 0,
          suspicious: true,
          reason: result.rejection_reason || '',
          raw_ocr_text: aiResponseText
        }
      } else {
        const mappedDocType = mapIdType(result.id_type || result.idType)
        const cleanNum = cleanFieldValue(result.id_number || result.idNumber || result.document_number || result.documentNumber)
        const cleanName = cleanFieldValue(result.full_name || result.fullName || result.name)
        const cleanDob = cleanFieldValue(result.date_of_birth || result.dateOfBirth || result.dob)
        const numericConfidence = mapConfidenceToNumeric(result.confidence?.overall || (result.confidence && typeof result.confidence === 'string' ? result.confidence : 'medium'))

        const isGovtId = mappedDocType !== 'UNKNOWN'
        const suspicious = numericConfidence < 0.40

        normalizedResult = {
          is_government_id: isGovtId,
          rejection_reason: null,
          document_type: mappedDocType,
          document_number: cleanNum,
          full_name: cleanName,
          date_of_birth: cleanDob,
          confidence: numericConfidence,
          suspicious: suspicious,
          reason: result.confidence?.notes || '',
          raw_ocr_text: aiResponseText
        }
      }
    }

    console.log('[VERIFY-FRONT] AI Result:', normalizedResult.document_type, 'Confidence:', normalizedResult.confidence)

    // 4. Validation and strict rejection
    // 4. Validation and strict rejection
    if (parseFailed) {
      const status = 'MANUAL_REVIEW'
      const finalReason = 'AI could not format data correctly. Saved for manual review.'
      const supabaseAdmin = createAdminClient()
      const identityRecord = {
        document_type: 'UNKNOWN',
        document_number: 'PENDING_REVIEW',
        full_name: 'Guest (Manual Review)',
        date_of_birth: '01/01/1990',
        document_confidence: 0,
        is_verified: true,
        verification_status: status,
        document_image_url: imageUrl,
        back_image_url: null,
        raw_ocr_text: aiResponseText,
        ocr_json: {},
        verification_reason: finalReason
      }
      console.log(`[VERIFY-FRONT] Parse failed. Saving as MANUAL_REVIEW: ${finalReason}`)
      const { data: inserted, error: dbError } = await supabaseAdmin
        .from('guest_identity')
        .insert([identityRecord])
        .select('id, verification_status')
        .single()
      if (dbError) {
        console.error('[VERIFY-FRONT] DB Insert failed:', dbError)
        return { success: false, error: 'Database error while saving identity.' }
      }
      return { success: true, guest_identity_id: inserted.id, status: inserted.verification_status, reason: finalReason }
    }

    if (normalizedResult.is_government_id === false) {
      const rejectionMsg = normalizedResult.rejection_reason ||
        'This does not appear to be a government-issued ID. Please upload a valid document such as Aadhaar, PAN, Passport, Voter ID, or Driving Licence.'
      return { success: false, error: rejectionMsg }
    }

    // Check validation criteria
    const hasName = normalizedResult.full_name && normalizedResult.full_name.trim() !== ''
    const hasDob = normalizedResult.date_of_birth && normalizedResult.date_of_birth.trim() !== ''
    const isKnownType = normalizedResult.document_type !== 'UNKNOWN'
    
    const docNumStr = normalizedResult.document_number || '';
    const cleanNum = docNumStr.trim().replace(/[\s-]/g, '');
    const hasDocNum = normalizedResult.document_type === 'AADHAAR' ? true : (docNumStr && docNumStr.trim() !== '')
    
    // Check format
    let validFormat = true
    if (normalizedResult.document_type === 'AADHAAR') {
      const is12Digit = /^\d{12}$/.test(cleanNum)
      const isMasked = /^[xX*\d]{12}$/.test(cleanNum) && /[xX*]/.test(cleanNum)
      const isLast4 = /^\d{4}$/.test(cleanNum)
      const isEmpty = cleanNum === ''
      if (!is12Digit && !isMasked && !isLast4 && !isEmpty) {
        validFormat = false
      }
    } else if (normalizedResult.document_type === 'PAN') {
      if (!/^[A-Z]{5}\d{4}[A-Z]$/i.test(cleanNum)) validFormat = false
    } else if (normalizedResult.document_type === 'PASSPORT') {
      const isIndian = /^[A-Z]\d{7}$/i.test(cleanNum)
      const isGeneral = /^[A-Z0-9]{6,12}$/i.test(cleanNum)
      if (!isIndian && !isGeneral) validFormat = false
    } else if (normalizedResult.document_type === 'DRIVING_LICENSE') {
      const cleanDl = cleanNum.replace(/[\s-/]/g, '')
      const modernFormat = /^[A-Z]{2}\d{13}$/i.test(cleanDl)
      const genericFormat = /^[A-Z]{2}[A-Z0-9]{9,15}$/i.test(cleanDl)
      if (!modernFormat && !genericFormat) validFormat = false
    } else if (normalizedResult.document_type === 'VOTER_ID') {
      const cleanVoter = cleanNum.replace(/[\s-/]/g, '')
      const modernFormat = /^[A-Z]{3}\d{7}$/i.test(cleanVoter)
      const legacyFormat = /^[A-Z]{2}\/\d{2}\/\d{3}\/\d{6}$/i.test(docNumStr.trim().replace(/[\s]/g, '') || '')
      const genericFormat = /^[A-Z]{2,3}[A-Z0-9]{6,12}$/i.test(cleanVoter)
      if (!modernFormat && !legacyFormat && !genericFormat) validFormat = false
    }

    const isHighQuality = !normalizedResult.suspicious && normalizedResult.confidence >= 0.40

    const isValid = hasName && hasDob && isKnownType && hasDocNum && validFormat && isHighQuality

    if (!isValid) {
      // Fallback to MANUAL_REVIEW instead of failing
      const status = 'MANUAL_REVIEW'
      let finalReason = 'Verification details incomplete. Saved for manual review.'
      if (!isHighQuality) finalReason = 'Image text is blurry or low confidence. Saved for manual review.'
      else if (!validFormat) finalReason = `Document number format is invalid (${normalizedResult.document_number}). Saved for manual review.`
      else if (!isKnownType) finalReason = 'Document type could not be recognized. Saved for manual review.'
      else if (!hasName || !hasDob) finalReason = 'Name or DOB missing from extraction. Saved for manual review.'

      const supabaseAdmin = createAdminClient()
      const identityRecord = {
        document_type: normalizedResult.document_type,
        document_number: normalizedResult.document_number || 'PENDING_REVIEW',
        full_name: normalizedResult.full_name || 'Guest (Manual Review)',
        date_of_birth: normalizedResult.date_of_birth || '01/01/1990',
        document_confidence: normalizedResult.confidence,
        is_verified: true,
        verification_status: status,
        document_image_url: imageUrl,
        back_image_url: null,
        raw_ocr_text: aiResponseText,
        ocr_json: result,
        verification_reason: finalReason
      }

      console.log(`[VERIFY-FRONT] ID failed validation. Saving as MANUAL_REVIEW: ${finalReason}`)
      const { data: inserted, error: dbError } = await supabaseAdmin
        .from('guest_identity')
        .insert([identityRecord])
        .select('id, verification_status')
        .single()

      if (dbError) {
        console.error('[VERIFY-FRONT] DB Insert failed:', dbError)
        return { success: false, error: 'Database error while saving identity.' }
      }

      return {
        success: true,
        guest_identity_id: inserted.id,
        status: inserted.verification_status,
        reason: finalReason
      }
    }

    // If we passed all checks, the status is VERIFIED
    const status = 'VERIFIED'
    const finalReason = 'Verified via automated OCR scan.'

    // 5. Save to guest_identity (front only, back_image_url will be updated later)
    const supabaseAdmin = createAdminClient()
    const identityRecord = {
      document_type: normalizedResult.document_type || 'UNKNOWN',
      document_number: normalizedResult.document_number,
      full_name: normalizedResult.full_name,
      date_of_birth: normalizedResult.date_of_birth,
      document_confidence: normalizedResult.confidence || 0,
      is_verified: true,
      verification_status: status,
      document_image_url: imageUrl,    // front image
      back_image_url: null,            // will be filled by uploadBackImage
      raw_ocr_text: normalizedResult.raw_ocr_text || aiResponseText || '',
      ocr_json: result,
      verification_reason: finalReason
    }

    console.log(`[VERIFY-FRONT] Inserting identity record. Status: ${status}`)
    const { data: inserted, error: dbError } = await supabaseAdmin
      .from('guest_identity')
      .insert([identityRecord])
      .select('id, verification_status')
      .single()

    if (dbError) {
      console.error('[VERIFY-FRONT] DB Insert failed:', dbError)
      return { success: false, error: 'Database error while saving identity.' }
    }

    return {
      success: true,
      guest_identity_id: inserted.id,
      status: inserted.verification_status,
      reason: finalReason
    }
  } catch (err: any) {
    console.error('[VERIFY-FRONT] Uncaught exception:', err)
    return { success: false, error: 'Internal system error during front ID verification.' }
  }
}

// ─── Action 2: Upload BACK ID → update the existing guest_identity record ──────
export async function uploadBackImage(formData: FormData) {
  console.log('[VERIFY-BACK] Uploading back ID image...')

  try {
    const file = formData.get('image') as File
    const identityId = formData.get('identityId') as string

    if (!file || file.size === 0) return { success: false, error: 'No image provided.' }
    if (!identityId) return { success: false, error: 'No identity ID provided.' }

    // Calculate SHA-256 hash of back image file (namespaced by version + side to prevent cache collisions)
    const arrayBuffer = await file.arrayBuffer()
    const fileBuffer = Buffer.from(arrayBuffer)
    const rawHash = crypto.createHash('sha256').update(fileBuffer).digest('hex')
    const imageHash = `${OCR_CACHE_VERSION}:back:${rawHash}`
    console.log(`[VERIFY-BACK] File size: ${fileBuffer.length} bytes, CacheKey: ${imageHash}`)

    // 1. Check persistent cache
    const cachedResult = await getCachedOcr(imageHash)

    // Upload back image to storage
    const backUrl = await uploadToStorage(file, 'temp_verification')
    if (!backUrl) return { success: false, error: 'Failed to upload back image.' }

    let result: any = null
    let aiResponseText = '{}'
    let aiUnavailableError = ''
    let aiErrorType: 'TIMEOUT' | 'RATE_LIMIT' | 'OTHER' | null = null
    let isFromCache = false

    if (cachedResult) {
      result = cachedResult
      aiResponseText = JSON.stringify(cachedResult)
      isFromCache = true
      console.log('[VERIFY-BACK] Using cached OCR result.')
    } else {
      console.log('[VERIFY-BACK] Cache MISS. Calling Gemini AI...')
      // Request deduplication
      let activePromise = inFlightRequests.get(imageHash)
      if (!activePromise) {
        activePromise = (async () => {
          const base64Data = fileBuffer.toString('base64')
          const response = await generateContentWithRetry({
            contents: [
              {
                role: 'user',
                parts: [{ inlineData: { data: base64Data, mimeType: file.type || 'image/jpeg' } }]
              }
            ],
            config: {
              systemInstruction: BACK_SYSTEM_PROMPT,
              temperature: 0.0,
              responseMimeType: 'application/json',
              maxOutputTokens: 2048,
              thinkingConfig: { thinkingBudget: 0 }
            }
          });
          return response?.text || '{}';
        })();

        inFlightRequests.set(imageHash, activePromise)
        activePromise.finally(() => inFlightRequests.delete(imageHash))
      } else {
        console.log('[VERIFY-BACK] Coalescing identical concurrent request...')
      }

      try {
        aiResponseText = await activePromise
      } catch (aiError: any) {
        const errMsg = aiError?.message || String(aiError)
        const errLower = errMsg.toLowerCase()
        console.error('[VERIFY-BACK] AI call failed:', errMsg)
        if (errMsg === 'AI_TIMEOUT') {
          aiErrorType = 'TIMEOUT'
          aiUnavailableError = 'Back side scanning timed out. Please tap Retry to scan again.'
        } else if (errMsg.includes('429') || errLower.includes('quota') || errLower.includes('resource_exhausted') || errLower.includes('toomanyrequests')) {
          aiErrorType = 'RATE_LIMIT'
          aiUnavailableError = 'ID verification service is momentarily busy. Please wait a few seconds and tap Retry.'
        } else {
          aiErrorType = 'OTHER'
          aiUnavailableError = 'Could not reach ID verification service. Please tap Retry.'
        }
      }
    }

    if (aiUnavailableError) {
      console.error(`[VERIFY-BACK] AI call failed (${aiErrorType}):`, aiUnavailableError)
      return {
        success: false,
        error: aiUnavailableError
      }
    }

    if (!isFromCache) {
      let parseFailed = false
      try {
        result = safeJsonParse(aiResponseText)
      } catch (fallbackErr) {
        console.error('[VERIFY-BACK] JSON parse failed. Raw preview:', aiResponseText?.slice(0, 300))
        parseFailed = true
      }

      if (parseFailed || !result) {
        return {
          success: false,
          error: 'Could not read back side of ID. Please ensure the image is clear and well-lit.'
        }
      }
    }

    const supabaseAdmin = createAdminClient()
    const { data: existingRecord, error: fetchError } = await supabaseAdmin
      .from('guest_identity')
      .select('id, document_type, document_number, document_image_url, date_of_birth, address, is_verified, verification_status')
      .eq('id', identityId)
      .single()

    if (fetchError || !existingRecord) {
      console.warn('[VERIFY-BACK] Could not fetch existing identity record:', fetchError)
      return { success: false, error: 'Could not find the corresponding front ID record. Please upload the front ID first.' }
    }

    const frontIdType = existingRecord.document_type
    const isPassport = frontIdType === 'PASSPORT'

    // 1. Strict rejection if image is not a government ID
    if (result.is_government_id === false && !isPassport) {
      const reason = result.rejection_reason || result.reason || 'This image does not appear to be the back side of a government ID. Please upload a valid document.'
      return { success: false, error: reason }
    }

    // 2. Document type match
    const backIdType = mapIdType(result.id_type || result.idType)
    if (backIdType !== 'UNKNOWN' && frontIdType !== 'UNKNOWN' && backIdType !== frontIdType && !isPassport) {
      return {
        success: false,
        error: `Back side document (${backIdType}) does not match front side (${frontIdType}). Please upload both sides of the same ID.`
      }
    }

    // 3. Document number match (for Aadhaar, etc.) — strictly enforced, with VID/PIN filtering and side-by-side OCR discrepancy cross-check
    const effectiveDocType = frontIdType !== 'UNKNOWN' ? frontIdType : backIdType
    const backIdNumber = cleanFieldValue(result.id_number || result.idNumber || result.document_number || result.documentNumber)
    const comparableBack = extractComparableIdDigits(backIdNumber, effectiveDocType)
    const comparableFront = extractComparableIdDigits(existingRecord.document_number, effectiveDocType)
    let reconciledFrontNumber: string | null = null

    if (comparableBack && comparableFront && !isPassport) {
      const digitsBack = comparableBack.digits
      const digitsFront = comparableFront.digits

      const isFullAadhaarMismatch =
        comparableBack.isFullAadhaar &&
        comparableFront.isFullAadhaar &&
        digitsBack !== digitsFront

      const last4Back = digitsBack.slice(-4)
      const last4Front = digitsFront.slice(-4)
      const isLast4Mismatch =
        last4Back.length === 4 &&
        last4Front.length === 4 &&
        last4Back !== last4Front

      if (isFullAadhaarMismatch || isLast4Mismatch) {
        console.warn(`[VERIFY-BACK] Single-pass ID number discrepancy detected (front="${existingRecord.document_number}", back="${backIdNumber}"). Running side-by-side verification...`)

        let pairVerifiedMatch = false
        if (existingRecord.document_image_url) {
          const pairCheck = await verifyFrontBackPairMatch(
            existingRecord.document_image_url,
            fileBuffer,
            file.type || 'image/jpeg',
            effectiveDocType || 'GOVERNMENT_ID'
          )
          console.log('[VERIFY-BACK] Side-by-side pair check result:', JSON.stringify(pairCheck))

          if (pairCheck.checked) {
            if (!pairCheck.backHasIdNumber) {
              // Back side did not actually contain a primary ID number (single-pass misread VID/PIN/noise)
              pairVerifiedMatch = true
            } else if (pairCheck.numbersMatch) {
              // Confirm both re-read numbers are actually consistent with each other
              const reFront = extractComparableIdDigits(pairCheck.verifiedFrontNumber, effectiveDocType)
              const reBack = extractComparableIdDigits(pairCheck.verifiedBackNumber, effectiveDocType)
              const reDigitsMatch =
                reFront && reBack
                  ? (reFront.isFullAadhaar && reBack.isFullAadhaar
                      ? reFront.digits === reBack.digits
                      : reFront.digits.slice(-4) === reBack.digits.slice(-4))
                  : true

              if (reDigitsMatch) {
                pairVerifiedMatch = true
                if (pairCheck.verifiedFrontNumber) {
                  reconciledFrontNumber = pairCheck.verifiedFrontNumber
                }
              }
            }
          }
        }

        if (!pairVerifiedMatch) {
          if (isFullAadhaarMismatch || effectiveDocType === 'AADHAAR') {
            return { success: false, error: 'Aadhaar number on back side does not match front side.' }
          }
          return { success: false, error: 'Document number on back side does not match front side.' }
        }
      }
    }

    // 4. Confidence / blurriness check
    const confidence = typeof result.confidence === 'number'
      ? result.confidence
      : mapConfidenceToNumeric(result.confidence?.overall || (typeof result.confidence === 'string' ? result.confidence : 'medium'))
    if (confidence < 0.35 && !isPassport) {
      return { success: false, error: 'Back side image text is blurry or unreadable. Please capture a sharper, well-lit photo.' }
    }

    // 5. Address check (Aadhaar, Voter ID, Driving Licence MUST have an address on back)
    const address = cleanFieldValue(result.address)
    if (frontIdType !== 'PAN' && frontIdType !== 'PASSPORT') {
      if (!address || address.trim().length < 5) {
        return {
          success: false,
          error: 'Could not extract residential address from back side. Please ensure the address text is clearly visible.'
        }
      }
    }

    // Cache only AFTER all validations pass so corrupt/incomplete OCR results never poison ocr_cache
    if (!isFromCache && result && result.is_government_id === true) {
      const sanitizedCacheResult = reconciledFrontNumber
        ? { ...result, id_number: reconciledFrontNumber }
        : result
      await saveCachedOcr(imageHash, sanitizedCacheResult, result.id_type || 'UNKNOWN')
    }

    const updates: any = { 
      back_image_url: backUrl,
      address: address || existingRecord.address,
      raw_ocr_text_back: aiResponseText,
      verification_status: 'VERIFIED',
      is_verified: true
    }
    if (reconciledFrontNumber) {
      updates.document_number = reconciledFrontNumber
    }

    const { error } = await supabaseAdmin
      .from('guest_identity')
      .update(updates)
      .eq('id', identityId)

    if (error) {
      console.error('[VERIFY-BACK] Failed to update record:', error)
      return { success: false, error: 'Failed to save back image to database.' }
    }

    console.log('[VERIFY-BACK] Back image verified successfully for identity:', identityId)
    return { success: true, back_image_url: backUrl, address, status: 'VERIFIED' }
  } catch (err: any) {
    console.error('[VERIFY-BACK] Uncaught exception:', err)
    return { success: false, error: 'Internal error during back image upload.' }
  }
}

// Keep old name as alias for backward compatibility
export async function uploadAndVerifyDocument(formData: FormData) {
  return uploadAndVerifyFront(formData)
}

// ─── Action 3: Upload Register Page → run handwritten OCR via Gemini ────────
export async function verifyRegisterOCR(formData: FormData) {
  console.log('[VERIFY-REGISTER-OCR] Starting register page OCR...')

  try {
    const file = formData.get('image') as File
    if (!file || file.size === 0) return { success: false, error: 'No image provided.' }

    // Calculate SHA-256 hash of register image file
    const arrayBuffer = await file.arrayBuffer()
    const fileBuffer = Buffer.from(arrayBuffer)
    const rawHash = crypto.createHash('sha256').update(fileBuffer).digest('hex')
    const imageHash = `${OCR_CACHE_VERSION}:register:${rawHash}`
    console.log(`[VERIFY-REGISTER-OCR] File size: ${fileBuffer.length} bytes, CacheKey: ${imageHash}`)

    // 1. Check persistent cache
    const cachedResult = await getCachedOcr(imageHash)

    // Upload register page image to storage
    const imageUrl = await uploadToStorage(file, 'temp_registers')
    if (!imageUrl) return { success: false, error: 'Failed to upload register image.' }

    const prompt = `Extract handwritten guest records. Return ONLY JSON:
{
  "guests": [
    {
      "guest_name": "Name",
      "mobile_number": "10-digit number or null",
      "id_type": "Aadhaar Card | Driving Licence | Voter ID | Passport | Other | None",
      "id_number": "ID or null",
      "checkin_date": "YYYY-MM-DD",
      "checkout_date": "YYYY-MM-DD or null",
      "confidence": "high | medium | low",
      "uncertain_fields": ["field_name"]
    }
  ]
}`;

    let result: any = null
    let aiResponseText = '{}'
    let aiUnavailableError = ''
    let isFromCache = false

    if (cachedResult) {
      result = cachedResult
      aiResponseText = JSON.stringify(cachedResult)
      isFromCache = true
      console.log('[VERIFY-REGISTER-OCR] Using cached OCR result.')
    } else {
      console.log('[VERIFY-REGISTER-OCR] Cache MISS. Calling Gemini AI...')
      // Request deduplication
      let activePromise = inFlightRequests.get(imageHash)
      if (!activePromise) {
        activePromise = (async () => {
          const base64Data = fileBuffer.toString('base64')
          const response = await generateContentWithRetry({
            contents: [
              {
                role: 'user',
                parts: [{ inlineData: { data: base64Data, mimeType: file.type || 'image/jpeg' } }]
              }
            ],
            config: {
              systemInstruction: prompt,
              temperature: 0.0,
              responseMimeType: 'application/json',
              maxOutputTokens: 2048,
              thinkingConfig: { thinkingBudget: 0 }
            }
          });
          return response?.text || '{}';
        })();

        inFlightRequests.set(imageHash, activePromise)
        activePromise.finally(() => inFlightRequests.delete(imageHash))
      } else {
        console.log('[VERIFY-REGISTER-OCR] Coalescing identical concurrent request...')
      }

      try {
        aiResponseText = await activePromise
      } catch (aiError: any) {
        console.error('[VERIFY-REGISTER-OCR] AI call failed:', aiError)
        if (aiError.message === 'AI_TIMEOUT') {
          aiUnavailableError = 'Scanning timed out. Please try again with a clearer, well-lit image.'
        } else {
          aiUnavailableError = `AI Error: ${aiError.message || String(aiError)}`
        }
      }
    }

    if (aiUnavailableError) {
      return { success: false, error: aiUnavailableError }
    }

    if (!isFromCache) {
      try {
        result = safeJsonParse(aiResponseText)
      } catch (fallbackErr) {
        return { success: false, error: 'AI could not format register data correctly. Please upload a clearer image.' }
      }

      // Cache it!
      if (result && result.guests && result.guests.length > 0) {
        await saveCachedOcr(imageHash, result, 'REGISTER')
      }
    }

    const guests = result.guests || []
    return {
      success: true,
      imageUrl,
      guests
    }
  } catch (err: any) {
    console.error('[VERIFY-REGISTER-OCR] Uncaught exception:', err)
    return { success: false, error: 'Internal system error during register OCR.' }
  }
}

