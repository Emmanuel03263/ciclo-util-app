export type UserRole = 'client' | 'technician' | 'admin';
export interface AppUser { id: string; name: string; email: string; role: UserRole; }
export interface ReusableObject { id: string; owner_id: string; name: string; category: string; description: string; condition: string; image_url?: string | null; created_at: string; }
export interface RepairRequest { id: string; object_id: string; owner_id: string; technician_id?: string | null; status: string; details: string; created_at: string; object_name?: string; }
export interface RepairQuote { id: string; request_id: string; technician_id: string; amount: number; message: string; status: string; created_at: string; technician_name?: string; }
export interface Donation { id: string; owner_id: string; title: string; category: string; description: string; condition: string; status: string; created_at: string; owner_name?: string; }
