export type UserRole = 'client' | 'technician' | 'admin';
export interface AppUser { id: string; name: string; email: string; role: UserRole; }
export interface ReusableObject { id: string; owner_id: string; name: string; category: string; description: string; condition: string; image_url?: string | null; created_at: string; }
export interface RepairRequest { id: string; object_id: string; owner_id: string; technician_id?: string | null; status: string; details: string; created_at: string; object_name?: string; object_image_url?: string | null; }
export interface RepairQuote { id: string; request_id: string; technician_id: string; amount: number; message: string; status: string; created_at: string; technician_name?: string; }
export interface Donation { id: string; owner_id: string; title: string; category: string; description: string; condition: string; status: string; image_url?: string | null; created_at: string; owner_name?: string; }
export interface DonationRequest { id: string; donation_id: string; requester_id: string; status: string; created_at: string; }
export interface TechnicianProfile { id: string; full_name: string; phone: string | null; avatar_url: string | null; }
