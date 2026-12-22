import { findResourceByName, RESOURCE_REGISTRY } from './campusData.ts';
import type { ParsedDisruption } from './types.ts';

/**
 * Clearly-labelled rule-based fallback parser for English, Hindi, and Marathi disruption inputs.
 * Used ONLY when Gemini AI is unavailable (or explicitly switched to fallback mode in Settings).
 * Never claims to be Gemini AI.
 */
export function parseDisruptionFallback(rawInput: string): ParsedDisruption {
  const text = rawInput.trim();
  const lower = text.toLowerCase();

  if (!text) {
    return {
      resourceType: null,
      resourceName: null,
      startHour: null,
      endHour: null,
      reason: '',
      clarificationRequired: true,
      clarificationQuestion: 'Please describe which faculty member, classroom, or lab is unavailable and for what time period.',
    };
  }

  // Detect rough language hint
  const hasDevanagari = /[\u0900-\u097F]/.test(text);
  const isMarathi = hasDevanagari && /(आहे|नाही|सुट्टी|नंतर|बंद|ते|आज|रजेवर|नाहीत)/.test(text);
  const detectedLanguage = isMarathi ? 'Marathi' : hasDevanagari ? 'Hindi' : 'English';

  // Match known resource (longest alias first so "Room 302" beats "302" cleanly)
  const matchedResources = RESOURCE_REGISTRY.filter((entry) =>
    entry.aliases.some((alias) => {
      const a = alias.toLowerCase();
      if (/^[a-z0-9 ]+$/.test(a)) {
        const escaped = a.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
        return new RegExp(`\\b${escaped}\\b`, 'i').test(lower);
      }
      return lower.includes(a);
    })
  );

  // Detect possible UNKNOWN resource mentions (e.g. "Mehta sir is absent", "Room 405 is down", "Lab 3 is broken")
  if (matchedResources.length === 0) {
    const unknownRoomMatch = text.match(/\b(room|classroom|class|lab|laboratory)\s*[-]?\s*(\d+[a-z]?)\b/i);
    if (unknownRoomMatch) {
      const attempted = `${unknownRoomMatch[1]} ${unknownRoomMatch[2]}`;
      return {
        resourceType: 'unknown',
        resourceName: attempted,
        startHour: null,
        endHour: null,
        reason: 'Unknown resource mentioned',
        clarificationRequired: true,
        unknownResource: true,
        detectedLanguage,
        clarificationQuestion: `"${attempted}" is not in the official campus resource registry. Known rooms/labs are: Room 301, Room 302, Room 303, Lab 1, and Lab 2.`,
      };
    }

    const unknownFacultyMatch = text.match(/\b([A-Z][a-z]{2,})\s+(?:sir|ma'am|madam|prof\.?|professor)\b/i);
    const genericWords = new Set(['the', 'our', 'my', 'a', 'this', 'today', 'that', 'one', 'some', 'any', 'prof', 'sir']);
    if (unknownFacultyMatch && !genericWords.has(unknownFacultyMatch[1].toLowerCase())) {
      const attempted = unknownFacultyMatch[1];
      const existing = findResourceByName(attempted);
      if (!existing) {
        return {
          resourceType: 'unknown',
          resourceName: attempted,
          startHour: null,
          endHour: null,
          reason: 'Unknown faculty mentioned',
          clarificationRequired: true,
          unknownResource: true,
          detectedLanguage,
          clarificationQuestion: `"${attempted}" is not in the official campus faculty registry. Known faculty are: Patil, Joshi, Deshmukh, and Kulkarni.`,
        };
      }
    }

    // Truly ambiguous input like "Sir is absent." or "Lab is down."
    const mentionsFacultyWord = /\b(sir|teacher|faculty|professor|prof|ma'am|madam)\b/i.test(lower) || /(सर|शिक्षक|प्राध्यापक)/.test(text);
    const mentionsLabWord = /\b(lab|laboratory|pc|pcs|computer)\b/i.test(lower) || /(लॅब|लैब|संगणक)/.test(text);
    const mentionsRoomWord = /\b(room|classroom|class|hall)\b/i.test(lower) || /(रूम|खोली|वर्ग)/.test(text);

    if (mentionsFacultyWord) {
      return {
        resourceType: 'faculty',
        resourceName: null,
        startHour: null,
        endHour: null,
        reason: 'Unspecified faculty absence',
        clarificationRequired: true,
        detectedLanguage,
        clarificationQuestion: 'Which faculty member is unavailable (Patil, Joshi, Deshmukh, or Kulkarni), and during which hours?',
      };
    }
    if (mentionsLabWord) {
      return {
        resourceType: 'lab',
        resourceName: null,
        startHour: null,
        endHour: null,
        reason: 'Unspecified lab failure',
        clarificationRequired: true,
        detectedLanguage,
        clarificationQuestion: 'Which laboratory is affected (Lab 1 or Lab 2), and during which hours?',
      };
    }
    if (mentionsRoomWord) {
      return {
        resourceType: 'room',
        resourceName: null,
        startHour: null,
        endHour: null,
        reason: 'Unspecified classroom unavailability',
        clarificationRequired: true,
        detectedLanguage,
        clarificationQuestion: 'Which room is unavailable (Room 301, Room 302, or Room 303), and during which hours?',
      };
    }

    return {
      resourceType: null,
      resourceName: null,
      startHour: null,
      endHour: null,
      reason: 'Insufficient disruption detail',
      clarificationRequired: true,
      detectedLanguage,
      clarificationQuestion: 'Please specify the faculty member, classroom, or lab affected (e.g., "Patil sir is on leave after 11." or "Lab 2 PCs are down today.").',
    };
  }

  if (matchedResources.length > 1) {
    // Prefer non-overlapping exact names if multiple matched
    const uniqueNames = matchedResources.map((r) => r.name);
    return {
      resourceType: null,
      resourceName: null,
      startHour: null,
      endHour: null,
      reason: 'Multiple resources mentioned',
      clarificationRequired: true,
      detectedLanguage,
      clarificationQuestion: `Multiple resources were mentioned (${uniqueNames.join(', ')}). Please submit one disruption at a time so each recovery plan can be reviewed cleanly.`,
    };
  }

  const resource = matchedResources[0];

  // Parse time window (10–13, where "1" means 13 / 1 PM)
  const normHour = (h: number) => (h >= 1 && h <= 6 ? h + 12 : h);
  let startHour = 10;
  let endHour = 13;

  // Range pattern: "10am to 11am", "11 AM - 12 PM", "11:00 to 12:00", "11–1", "11 ते 1", "11 से 12"
  const timeToken = '(10|11|12|1|13)(?::00)?\\s*(?:am|pm)?';
  const rangeMatch = lower.match(new RegExp(`\\b${timeToken}\\s*(?:to|-|–|—|ते|से)\\s*${timeToken}\\b`, 'i'));
  const afterMatch = lower.match(new RegExp(`(?:after|post|from|since)\\s*${timeToken}\\b`, 'i'));
  const afterHindiMarathi = lower.match(/\b(10|11|12|1)\s*(?:बजे\s*के\s*बाद|के\s*बाद|नंतर|वाजल्यानंतर|से|पासून)/);
  const afterPrefixIndic = lower.match(/(?:नंतर|के\s*बाद|पासून)\s*(10|11|12|1)\b/);
  const beforeMatch = lower.match(new RegExp(`(?:before|until|till|upto|up to)\\s*${timeToken}\\b`, 'i'));
  const wholeDay = /(entire day|whole day|all day|full day|today|absent|leave|down|unavailable|सुट्टीवर|रजेवर|बंद|नाही|अनुपस्थित|आज|पूरा दिन)/.test(lower);

  if (rangeMatch) {
    startHour = normHour(parseInt(rangeMatch[1], 10));
    endHour = normHour(parseInt(rangeMatch[2], 10));
    if (startHour < 10 || endHour > 13 || endHour <= startHour) {
      return {
        resourceType: resource.type,
        resourceName: resource.name,
        startHour: null,
        endHour: null,
        reason: 'Invalid time range',
        clarificationRequired: true,
        detectedLanguage,
        clarificationQuestion: `The range "${rangeMatch[0]}" is outside today's campus hours (10:00 AM – 1:00 PM) or reversed. Please enter a valid range like 10–11, 11–12, or 12–1.`,
      };
    }
  } else if (afterMatch) {
    startHour = normHour(parseInt(afterMatch[1], 10));
    if (startHour >= 13 || startHour < 10) {
      return {
        resourceType: resource.type,
        resourceName: resource.name,
        startHour: null,
        endHour: null,
        reason: 'Time outside campus schedule',
        clarificationRequired: true,
        detectedLanguage,
        clarificationQuestion: `Today's campus schedule runs 10:00 AM – 1:00 PM. Please clarify which period ${resource.name} is unavailable (e.g., after 11, after 12, or entire day).`,
      };
    }
    endHour = 13;
  } else if (afterHindiMarathi) {
    startHour = normHour(parseInt(afterHindiMarathi[1], 10));
    if (startHour >= 13 || startHour < 10) {
      return {
        resourceType: resource.type,
        resourceName: resource.name,
        startHour: null,
        endHour: null,
        reason: 'Time outside campus schedule',
        clarificationRequired: true,
        detectedLanguage,
        clarificationQuestion: `Campus schedule runs 10:00 AM – 1:00 PM. Please clarify a valid period for ${resource.name}.`,
      };
    }
    endHour = 13;
  } else if (afterPrefixIndic) {
    startHour = normHour(parseInt(afterPrefixIndic[1], 10));
    endHour = 13;
  } else if (beforeMatch) {
    startHour = 10;
    endHour = normHour(parseInt(beforeMatch[1], 10));
    if (endHour <= 10 || endHour > 13) {
      return {
        resourceType: resource.type,
        resourceName: resource.name,
        startHour: null,
        endHour: null,
        reason: 'Time outside campus schedule',
        clarificationRequired: true,
        detectedLanguage,
        clarificationQuestion: `Campus schedule runs 10:00 AM – 1:00 PM. Please specify a valid end time for ${resource.name} (11, 12, or 1 PM).`,
      };
    }
  } else if (wholeDay) {
    startHour = 10;
    endHour = 13;
  } else {
    return {
      resourceType: resource.type,
      resourceName: resource.name,
      startHour: null,
      endHour: null,
      reason: 'Time window not specified',
      clarificationRequired: true,
      detectedLanguage,
      clarificationQuestion: `For what period is ${resource.name} unavailable? (e.g., 10–11, 11–12, after 12, or entire day)`,
    };
  }

  // Extract concise human-readable reason
  let reason = 'Unavailable';
  if (/(pc|pcs|computer|system|network|power|hardware|down|broken|fail|failure|बंद|खराब|बिघाड)/.test(lower)) {
    reason = 'Equipment / technical failure';
  } else if (/(leave|absent|sick|medical|emergency|unwell|out|won't be|not coming|सुट्टी|रजेवर|गैरहजर|अनुपस्थित|नाही)/.test(lower)) {
    reason = resource.type === 'faculty' ? 'Faculty leave / absence' : 'Unavailable';
  } else if (/(maintenance|repair|cleaning|exam|meeting|reserved|occupied|दुरुस्ती|मीटिंग)/.test(lower)) {
    reason = 'Scheduled maintenance / reserved';
  }

  return {
    resourceType: resource.type,
    resourceName: resource.name,
    startHour: Math.max(10, Math.min(12, startHour)),
    endHour: Math.max(Math.min(13, endHour), Math.min(13, Math.max(10, startHour) + 1)),
    reason,
    clarificationRequired: false,
    clarificationQuestion: null,
    detectedLanguage,
  };
}
