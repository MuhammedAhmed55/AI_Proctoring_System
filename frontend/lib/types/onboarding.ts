export interface StudentOnboardingData {
  requestedRole: "STUDENT";
  fullName: string;
  phone?: string;
  studentId?: string;
  department?: string;
  program?: string;
  academicSession?: string;
  semester?: string;
  section?: string;
}

export interface TeacherOnboardingData {
  requestedRole: "TEACHER";
  fullName: string;
  phone?: string;
  employeeId?: string;
  department?: string;
  qualification?: string;
}

export type OnboardingData = StudentOnboardingData | TeacherOnboardingData;
