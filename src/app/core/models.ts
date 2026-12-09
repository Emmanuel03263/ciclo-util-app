export type UserRole = 'client' | 'technician' | 'admin';
export interface AppUser { id: string; name: string; email: string; role: UserRole; }
export interface ReusableObject { id: string; owner_id: string; name: string; category: string; description: string; condition: string; image_url?: string | null; created_at: string; }
export interface RepairRequest { id: string; object_id: string; owner_id: string; technician_id?: string | null; status: string; details: string; created_at: string; object_name?: string; object_image_url?: string | null; }
export interface RepairQuote { id: string; request_id: string; technician_id: string; amount: number; message: string; status: string; created_at: string; technician_name?: string; }
export interface Donation { id: string; owner_id: string; title: string; category: string; description: string; condition: string; status: string; image_url?: string | null; created_at: string; owner_name?: string; }
export interface DonationRequest { id: string; donation_id: string; requester_id: string; status: string; created_at: string; }
export interface TechnicianProfile { id: string; full_name: string; phone: string | null; avatar_url: string | null; bio: string; specialties: string[]; service_area: string; average_rating: number; review_count: number; }
export interface TechnicianApplication { id: string; user_id: string; applicant_name: string; bio: string; specialties: string[]; service_area: string; phone: string; status: 'pendiente' | 'aprobada' | 'rechazada'; review_note: string | null; created_at: string; }
export interface AppNotification { id: string; title: string; body: string; read_at: string | null; created_at: string; }
export interface RepairReview { id: string; request_id: string; reviewer_id: string; technician_id: string; rating: number; comment: string | null; created_at: string; }
export interface ChatConversation { id: string; client_id: string; technician_id: string; other_user_id: string; other_name: string; updated_at: string; last_message: string; last_message_at: string | null; conversation_kind?: 'tecnico' | 'donacion'; context_title?: string | null; }
export interface ChatMessage { id: string; conversation_id: string; sender_id: string; body: string; created_at: string; }
