export interface Building {
  num: number;
  code: string;
  name: string;
  short: string;
  lat: number;
  lng: number;
  color: string;
  category: string;
}

export interface BuggyStop {
  num: number;
  code: string;
  name: string;
  lat: number;
  lng: number;
  description?: string;
  is_active?: boolean;
}

export interface BuggyVehicle {
  id: string;
  name: string;
  vehicle_no: string;
  driver_name: string;
  driver_phone: string;
  status: 'idle' | 'en_route' | 'charging' | 'maintenance' | 'offline';
  battery_pct: number;
  available_seats: number;
  total_seats: number;
  current_stop_code?: string;
  eta_minutes?: number;
}

export interface RideBooking {
  id: string;
  booking_id: string;
  pickup_stop: string;
  pickup_stop_code: string;
  dropoff_stop: string;
  dropoff_stop_code: string;
  passenger_count: number;
  status: 'confirmed' | 'queued' | 'picked_up' | 'completed' | 'cancelled';
  estimated_wait?: string;
  created_at: string;
  booked_by?: string;
}

export interface UserProfile {
  id?: string;
  name: string;
  email: string;
  phone?: string;
  role: 'admin' | 'driver' | 'staff' | 'patient' | 'visitor';
}

// Preserves the exact campus GPS projection from esic-campus-nav.vercel.app
function toCampusLatLng(px: number, py: number): { lat: number; lng: number } {
  const lng = 76.8695 + ((px - 20) / 980) * 0.0054;
  const lat = 17.3254 - ((py - 80) / 500) * 0.0057;
  return {
    lat: Math.round(lat * 100000) / 100000,
    lng: Math.round(lng * 100000) / 100000,
  };
}

export const CAMPUS_CENTER = { lat: 17.32235, lng: 76.87225 };

export const CAMPUS_BUILDINGS: Building[] = [
  { num: 1, code: 'MED_COL', name: 'ESIC Medical College & PGIMSR', short: 'Medical College', ...toCampusLatLng(390, 435), color: '#1565C0', category: 'college' },
  { num: 2, code: 'HOSP_OPD', name: 'Main Hospital & OPD', short: 'Main Hospital', ...toCampusLatLng(600, 435), color: '#E53935', category: 'hospital' },
  { num: 3, code: 'BLOOD_BANK', name: 'ESIC Blood Bank Gulbarga', short: 'Blood Bank', ...toCampusLatLng(590, 320), color: '#B71C1C', category: 'blood_bank' },
  { num: 4, code: 'DENTAL', name: 'Dental & Nursing College', short: 'Dental College', ...toCampusLatLng(885, 265), color: '#AD1457', category: 'dental' },
  { num: 5, code: 'AUDITORIUM', name: 'ESIC International Auditorium', short: 'Auditorium', ...toCampusLatLng(385, 275), color: '#00838F', category: 'amenity' },
  { num: 6, code: 'ADMIN', name: 'Academic Administration Block', short: 'Admin Block', ...toCampusLatLng(130, 455), color: '#6A1B9A', category: 'admin' },
  { num: 7, code: 'GIRLS_HST', name: 'Girls Hostel', short: 'Girls Hostel', ...toCampusLatLng(885, 185), color: '#EF8C00', category: 'hostel' },
  { num: 8, code: 'STAFF_PG', name: 'Staff Quarters / PG Resident Blocks', short: 'PG Quarters', ...toCampusLatLng(130, 120), color: '#EF8C00', category: 'hostel' },
  { num: 9, code: 'RESEARCH', name: 'Research Block', short: 'Research Block', ...toCampusLatLng(570, 265), color: '#1565C0', category: 'college' },
  { num: 10, code: 'BOYS_HST', name: 'Boys Hostel', short: 'Boys Hostel', ...toCampusLatLng(130, 185), color: '#EF8C00', category: 'hostel' },
  { num: 11, code: 'STAFF_QTR', name: 'Staff Quarters / Boys Hostel', short: 'Staff Quarters', ...toCampusLatLng(130, 270), color: '#EF8C00', category: 'hostel' },
  { num: 12, code: 'ACAD_RES', name: 'Academic Research Block', short: 'Academic Research', ...toCampusLatLng(385, 185), color: '#1565C0', category: 'college' },
  { num: 13, code: 'DENTAL_2', name: 'Dental & Nursing College (Block 2)', short: 'Dental Block 2', ...toCampusLatLng(820, 350), color: '#AD1457', category: 'dental' },
  { num: 14, code: 'DENTAL_3', name: 'Dental & Nursing College (Block 3)', short: 'Dental Block 3', ...toCampusLatLng(885, 350), color: '#AD1457', category: 'dental' },
  { num: 15, code: 'SPORTS', name: 'Sports Ground & Court', short: 'Sports Ground', ...toCampusLatLng(625, 185), color: '#2E7D32', category: 'sports' },
  { num: 16, code: 'REHAB', name: 'Physiotherapy & Rehab Centre', short: 'Physio Centre', ...toCampusLatLng(130, 350), color: '#00695C', category: 'rehab' },
  { num: 17, code: 'SKILLS_LAB', name: 'Clinical Skills & Simulation Lab', short: 'Skills Lab', ...toCampusLatLng(885, 455), color: '#455A64', category: 'skills_lab' },
];

export const BUGGY_STOPS: BuggyStop[] = [
  { num: 1, code: 'BS01', name: 'Main Gate South', ...toCampusLatLng(540, 575), description: 'Sedam Road entrance', is_active: true },
  { num: 2, code: 'BS02', name: 'Medical College', ...toCampusLatLng(390, 490), description: 'PGIMSR building', is_active: true },
  { num: 3, code: 'BS03', name: 'Main Hospital / OPD', ...toCampusLatLng(600, 490), description: 'Ground Floor drop-off', is_active: true },
  { num: 4, code: 'BS04', name: 'Blood Bank', ...toCampusLatLng(590, 380), description: 'Transfusion services', is_active: true },
  { num: 5, code: 'BS05', name: 'Auditorium', ...toCampusLatLng(385, 370), description: 'Events & conferences', is_active: true },
  { num: 6, code: 'BS06', name: 'Admin Block West', ...toCampusLatLng(230, 490), description: 'Academic admin access', is_active: true },
  { num: 7, code: 'BS07', name: 'Girls Hostel', ...toCampusLatLng(885, 240), description: 'East residential zone', is_active: true },
  { num: 8, code: 'BS08', name: 'PG Staff Quarters', ...toCampusLatLng(130, 155), description: 'Staff quarters NW', is_active: true },
  { num: 9, code: 'BS09', name: 'Boys Hostel', ...toCampusLatLng(230, 155), description: 'Staff quarters N', is_active: true },
  { num: 10, code: 'BS10', name: 'Staff Quarters', ...toCampusLatLng(130, 230), description: 'West residential road', is_active: true },
  { num: 11, code: 'BS11', name: 'Sports Ground', ...toCampusLatLng(620, 240), description: 'Athletics area', is_active: true },
  { num: 12, code: 'BS12', name: 'Dental & Nursing', ...toCampusLatLng(885, 320), description: 'Dental college block', is_active: true },
  { num: 13, code: 'BS13', name: 'Clinical Skills Lab', ...toCampusLatLng(885, 490), description: 'Simulation lab stop', is_active: true },
  { num: 14, code: 'BS14', name: 'Physio & Rehab', ...toCampusLatLng(230, 390), description: 'Rehab centre access', is_active: true },
];

export const DEMO_ACCOUNTS = [
  { role: 'admin' as const, label: 'Admin', name: 'Admin User', email: 'admin@esic.in', color: '#991B1B', bg: '#FEE2E2' },
  { role: 'driver' as const, label: 'Driver', name: 'Raju Kumar', email: 'driver@esic.in', color: '#92400E', bg: '#FEF3C7' },
  { role: 'staff' as const, label: 'Staff', name: 'Dr. Priya Sharma', email: 'staff@esic.in', color: '#065F46', bg: '#D1FAE5' },
  { role: 'patient' as const, label: 'Patient', name: 'Ramesh Kumar', email: 'patient@esic.in', color: '#1E40AF', bg: '#DBEAFE' },
];

export const BUGGY_STATUS_STYLES: Record<string, { color: string; bg: string; dot: string; label: string }> = {
  idle: { color: '#2E7D32', bg: '#E8F5E9', dot: '#16A34A', label: 'Available' },
  en_route: { color: '#1565C0', bg: '#E3F2FD', dot: '#2563EB', label: 'En Route' },
  charging: { color: '#B8860B', bg: '#FFF8E1', dot: '#D97706', label: 'Charging' },
  maintenance: { color: '#C62828', bg: '#FFEBEE', dot: '#DC2626', label: 'Maintenance' },
  offline: { color: '#607D8B', bg: '#ECEFF1', dot: '#9CA3AF', label: 'Offline' },
};

export const ROLE_STYLES: Record<string, { label: string; desc: string; color: string; bg: string }> = {
  admin: { label: 'Administrator', desc: 'Full system access — fleet, bookings, user management', color: '#C62828', bg: '#FFEBEE' },
  driver: { label: 'E-Buggy Driver', desc: 'Manage rides, update fleet status, scan passenger QR codes', color: '#B8860B', bg: '#FFF8E1' },
  staff: { label: 'Hospital Staff', desc: 'Campus navigation, department lookup, ride booking', color: '#1565C0', bg: '#E3F2FD' },
  patient: { label: 'Patient', desc: 'Find departments, book e-buggy rides, get directions', color: '#2E7D32', bg: '#E8F5E9' },
  visitor: { label: 'Visitor / Guest', desc: 'Navigate the campus and locate hospital services', color: '#37474F', bg: '#ECEFF1' },
};

export function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return Math.round(R * c);
}

export function formatDistance(meters: number): string {
  if (meters < 1000) return `${meters} m`;
  return `${(meters / 1000).toFixed(2)} km`;
}
