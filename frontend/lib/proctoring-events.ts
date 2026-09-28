import {
  AppWindow,
  BookOpen,
  Minimize2,
  ScanEye,
  ShieldAlert,
  Smartphone,
  UserRoundX,
  Users,
  VideoOff,
  type LucideIcon,
} from "lucide-react";

/**
 * How a proctoring event is presented, in one place.
 *
 * The label, the caveat and the icon for a detection kind were previously
 * copied between the review tabs and the evidence gallery. Two copies of the
 * same wording is two chances for the review screen and the evidence screen to
 * describe the same event differently, which is exactly the sort of drift a
 * teacher would have to resolve on their own.
 *
 * The kinds mirror the detectors in the proctoring service. Nothing is listed
 * here that the system does not actually emit.
 */
export const EVENT_LABELS: Record<string, string> = {
  PHONE_DETECTED: "Phone detected",
  BOOK_DETECTED: "Book or notes detected",
  MULTIPLE_FACE_DETECTED: "More than one person detected",
  FACE_ABSENT: "Face not visible",
  LOOKING_AWAY: "Looking away from the screen",
  TAB_SWITCH: "Switched away from the exam tab",
  FULLSCREEN_EXIT: "Left fullscreen",
  CAMERA_DISABLED: "Camera stopped",
};

/** What a detection means, and — as importantly — what else could cause it. */
export const EVENT_NOTES: Record<string, string> = {
  PHONE_DETECTED:
    "An object classified as a phone appeared in frame. Remote controls, calculators and dark rectangular objects are common false positives.",
  BOOK_DETECTED:
    "An object classified as a book or notes appeared in frame. Permitted materials and closed laptops can trigger this.",
  MULTIPLE_FACE_DETECTED:
    "More than one person was visible. Someone passing behind the candidate produces this as readily as someone assisting them.",
  FACE_ABSENT:
    "No face was detected for a sustained period. A camera fault, a dropped stream or poor lighting produce the same signal as leaving the seat.",
  LOOKING_AWAY:
    "Head pose was outside the configured limits for a sustained period. Reading a question on a second monitor, or simply looking down to think, can produce this.",
  TAB_SWITCH:
    "The browser reported the exam tab losing focus. Notifications and system dialogs can cause this without the candidate acting.",
  FULLSCREEN_EXIT: "The exam left fullscreen. Some system dialogs force this.",
  CAMERA_DISABLED:
    "The camera stream stopped. A revoked permission, an unplugged device or a browser fault all produce this.",
};

const EVENT_ICONS: Record<string, LucideIcon> = {
  PHONE_DETECTED: Smartphone,
  BOOK_DETECTED: BookOpen,
  MULTIPLE_FACE_DETECTED: Users,
  FACE_ABSENT: UserRoundX,
  LOOKING_AWAY: ScanEye,
  TAB_SWITCH: AppWindow,
  FULLSCREEN_EXIT: Minimize2,
  CAMERA_DISABLED: VideoOff,
};

/** The raw kind is the fallback: an unknown detector is shown, not swallowed. */
export function eventLabel(kind: string): string {
  return EVENT_LABELS[kind] ?? kind;
}

export function eventIcon(kind: string): LucideIcon {
  return EVENT_ICONS[kind] ?? ShieldAlert;
}

/** Soft-tinted severity pill, matching the bands used across the module. */
export const SEVERITY_STYLES: Record<string, string> = {
  HIGH: "bg-destructive/12 text-destructive",
  MEDIUM: "bg-amber-500/12 text-amber-700 dark:text-amber-400",
  LOW: "bg-muted text-muted-foreground",
};

export function severityStyle(severity: string | null): string {
  return (severity && SEVERITY_STYLES[severity]) || SEVERITY_STYLES.LOW;
}
