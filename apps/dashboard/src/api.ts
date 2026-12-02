import type {
  CenterAdminUpdateInput,
  CenterCreateInput,
  AvailabilityCreateInput,
  AvailabilityUpdateInput,
  BookingType,
  CenterSettingsInput,
  ChangePasswordInput,
  CopyWeekInput,
  DoctorInput,
  DoctorServicesInput,
  LoginInput,
  MeResponse,
  MessageTemplateKey,
  NewPatientInput,
  RequestStatus,
  RescheduleInput,
  StaffAppointmentInput,
  StatusActionInput,
  SpecialtyInput,
  TemplatesUpdateInput,
  UserCreateInput,
  UserUpdateInput,
} from "@mc/shared";
import type {
  ActivityItem,
  Appointment,
  AppointmentDetail,
  BookingRequest,
  NotificationItem,
  Patient,
  PatientDetail,
  TodayResponse,
  WhatsAppMessage,
  AffectedAppointment,
  AvailabilitySession,
  Center,
  CenterWithCounts,
  CopyWeekResult,
  Doctor,
  MessageTemplate,
  SlotsResult,
  Specialty,
  StaffUser,
} from "./types";

export class ApiRequestError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    readonly fields: Record<string, string> = {},
    /** Full error body, for endpoints that return extra details (e.g. affected appointments). */
    readonly body: unknown = null,
  ) {
    super(code);
  }
}

type ErrorBody = { error?: { code?: string; fields?: Record<string, string> } } | null;

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`/api${path}`, {
      ...init,
      credentials: "same-origin",
      headers: { "content-type": "application/json", ...init.headers },
    });
  } catch {
    throw new ApiRequestError(0, "network_error");
  }
  const body = (await res.json().catch(() => null)) as ErrorBody;
  if (!res.ok) throw new ApiRequestError(res.status, body?.error?.code ?? "generic", body?.error?.fields ?? {}, body);
  return body as T;
}

const get = <T>(path: string) => request<T>(path);
const send = <T>(method: string, path: string, body: unknown = {}) =>
  request<T>(path, { method, body: JSON.stringify(body) });
const upload = <T>(path: string, file: Blob, method = "PUT") =>
  request<T>(path, { method, body: file, headers: { "content-type": file.type } });

export const api = {
  // auth
  me: () => get<MeResponse>("/auth/me"),
  login: (input: LoginInput) => send<MeResponse>("POST", "/auth/login", input),
  logout: () => send<{ ok: true }>("POST", "/auth/logout"),
  changePassword: (input: ChangePasswordInput) => send<{ ok: true }>("POST", "/auth/change-password", input),
  mfaSetup: () => send<{ secret: string; otpauthUri: string }>("POST", "/auth/mfa/setup"),
  mfaVerify: (code: string) => send<MeResponse>("POST", "/auth/mfa/verify", { code }),

  // platform (super admin)
  admin: {
    stats: () => get<{ centers: number; activeUsers: number; usersSignedInLast7Days: number }>("/admin/stats"),
    centers: () => get<{ centers: CenterWithCounts[] }>("/admin/centers"),
    center: (id: string) => get<{ center: Center }>(`/admin/centers/${id}`),
    createCenter: (input: CenterCreateInput) => send<{ center: Center }>("POST", "/admin/centers", input),
    updateCenter: (id: string, input: CenterAdminUpdateInput) => send<{ center: Center }>("PATCH", `/admin/centers/${id}`, input),
    users: (centerId: string) => get<{ users: StaffUser[] }>(`/admin/centers/${centerId}/users`),
    createUser: (centerId: string, input: UserCreateInput) =>
      send<{ user: StaffUser; temporaryPassword: string }>("POST", `/admin/centers/${centerId}/users`, input),
    updateUser: (id: string, input: UserUpdateInput) => send<{ user: StaffUser }>("PATCH", `/admin/users/${id}`, input),
    resetPassword: (id: string) => send<{ temporaryPassword: string }>("POST", `/admin/users/${id}/reset-password`),
    startSupport: (centerId: string) => send<{ ok: true }>("POST", "/admin/support", { centerId }),
    exitSupport: () => send<{ ok: true }>("POST", "/admin/support/exit"),
    activity: (params: { centerId?: string; supportOnly?: boolean }) => {
      const q = new URLSearchParams();
      if (params.centerId) q.set("centerId", params.centerId);
      if (params.supportOnly) q.set("supportOnly", "1");
      return get<{ activity: ActivityItem[] }>(`/admin/activity?${q}`);
    },
  },

  // center (manager / support)
  center: {
    settings: () => get<{ center: Center }>("/center/settings"),
    updateSettings: (input: CenterSettingsInput) => send<{ center: Center }>("PATCH", "/center/settings", input),
    uploadLogo: (file: Blob) => upload<{ logoUrl: string }>("/center/logo", file),
    uploadImage: (kind: "logo" | "logo-dark" | "cover", file: Blob) => upload<{ url: string }>(`/center/images/${kind}`, file),
    removeImage: (kind: "logo" | "logo-dark" | "cover") => send<{ ok: true }>("DELETE", `/center/images/${kind}`),
    addGalleryPhoto: (file: Blob) => upload<{ gallery: Center["gallery"] }>("/center/gallery", file, "POST"),
    updateGallery: (items: Center["gallery"]) => send<{ gallery: Center["gallery"] }>("PUT", "/center/gallery", { items }),
    templates: () => get<{ templates: MessageTemplate[] }>("/center/templates"),
    updateTemplates: (input: TemplatesUpdateInput) => send<{ templates: MessageTemplate[] }>("PUT", "/center/templates", input),
    users: () => get<{ users: StaffUser[] }>("/center/users"),
    createUser: (input: UserCreateInput) => send<{ user: StaffUser; temporaryPassword: string }>("POST", "/center/users", input),
    updateUser: (id: string, input: UserUpdateInput) => send<{ user: StaffUser }>("PATCH", `/center/users/${id}`, input),
    resetPassword: (id: string) => send<{ temporaryPassword: string }>("POST", `/center/users/${id}/reset-password`),
    specialties: () => get<{ specialties: Specialty[] }>("/center/specialties"),
    createSpecialty: (input: SpecialtyInput) => send<{ specialty: Specialty }>("POST", "/center/specialties", input),
    updateSpecialty: (id: string, input: Partial<SpecialtyInput>) =>
      send<{ specialty: Specialty }>("PATCH", `/center/specialties/${id}`, input),
    doctors: () => get<{ doctors: Doctor[] }>("/center/doctors"),
    doctor: (id: string) => get<{ doctor: Doctor }>(`/center/doctors/${id}`),
    createDoctor: (input: DoctorInput) => send<{ doctor: Doctor }>("POST", "/center/doctors", input),
    updateDoctor: (id: string, input: Partial<DoctorInput>) => send<{ doctor: Doctor }>("PATCH", `/center/doctors/${id}`, input),
    updateServices: (id: string, input: DoctorServicesInput) =>
      send<{ doctor: Doctor }>("PUT", `/center/doctors/${id}/services`, input),
    uploadPhoto: (id: string, file: Blob) => upload<{ photoUrl: string }>(`/center/doctors/${id}/photo`, file),
    removePhoto: (id: string) => send<{ ok: true }>("DELETE", `/center/doctors/${id}/photo`),

    availability: (params: { from: string; to: string; doctorId?: string }) => {
      const q = new URLSearchParams({ from: params.from, to: params.to });
      if (params.doctorId) q.set("doctorId", params.doctorId);
      return get<{ sessions: AvailabilitySession[] }>(`/center/availability?${q}`);
    },
    createSession: (input: AvailabilityCreateInput) => send<{ session: AvailabilitySession }>("POST", "/center/availability", input),
    updateSession: (id: string, input: AvailabilityUpdateInput) =>
      send<{ session: AvailabilitySession; affected: AffectedAppointment[] }>("PATCH", `/center/availability/${id}`, input),
    deleteSession: (id: string, confirm = false) =>
      send<{ ok: true; affected: AffectedAppointment[] }>("DELETE", `/center/availability/${id}${confirm ? "?confirm=1" : ""}`),
    copyWeek: (input: CopyWeekInput) => send<CopyWeekResult>("POST", "/center/availability/copy-week", input),
    slots: (doctorId: string, bookingType: BookingType, from: string, days = 7) =>
      get<SlotsResult>(`/center/availability/slots/${doctorId}?bookingType=${bookingType}&from=${from}&days=${days}`),
  },

  // reception (M4)
  reception: {
    today: () => get<TodayResponse>("/center/appointments/today"),
    appointments: (params: { from: string; to: string; doctorId?: string }) => {
      const q = new URLSearchParams({ from: params.from, to: params.to });
      if (params.doctorId) q.set("doctorId", params.doctorId);
      return get<{ appointments: Appointment[] }>(`/center/appointments?${q}`);
    },
    appointment: (id: string) => get<AppointmentDetail>(`/center/appointments/${id}`),
    createAppointment: (input: StaffAppointmentInput) => send<{ appointment: Appointment }>("POST", "/center/appointments", input),
    setStatus: (id: string, input: StatusActionInput) => send<{ appointment: Appointment }>("POST", `/center/appointments/${id}/status`, input),
    reschedule: (id: string, input: RescheduleInput) => send<{ appointment: Appointment }>("POST", `/center/appointments/${id}/reschedule`, input),
    updateAppointment: (id: string, input: { internalNote: string | null }) =>
      send<{ appointment: Appointment }>("PATCH", `/center/appointments/${id}`, input),
    appointmentMessage: (id: string, templateKey: MessageTemplateKey) =>
      send<WhatsAppMessage>("POST", `/center/appointments/${id}/messages`, { templateKey }),

    requests: (status?: RequestStatus) => get<{ requests: BookingRequest[] }>(`/center/requests${status ? `?status=${status}` : ""}`),
    updateRequest: (id: string, status: "new" | "contacted" | "declined") =>
      send<{ request: BookingRequest }>("PATCH", `/center/requests/${id}`, { status }),
    requestMessage: (id: string) => send<WhatsAppMessage>("POST", `/center/requests/${id}/messages`),

    notifications: () => get<{ items: NotificationItem[]; unread: number }>("/center/notifications"),
    markNotificationsSeen: () => send<{ ok: true }>("POST", "/center/notifications/seen"),
    patients: (q: string) => get<{ patients: Patient[] }>(`/center/patients?q=${encodeURIComponent(q)}`),
    patient: (id: string) => get<PatientDetail>(`/center/patients/${id}`),
    createPatient: (input: NewPatientInput) => send<{ patient: Patient }>("POST", "/center/patients", input),
    updatePatient: (id: string, input: Partial<NewPatientInput>) => send<{ patient: Patient }>("PATCH", `/center/patients/${id}`, input),
    mergePatient: (id: string, intoId: string) => send<{ ok: true; patientId: string }>("POST", `/center/patients/${id}/merge`, { intoId }),
  },
};
