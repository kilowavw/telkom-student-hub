export type Gender = 'female' | 'male' | 'other';
export type PassengerPreference = Gender | 'any';
export type AccountRole = 'member' | 'admin' | 'driver' | 'passenger';

export interface Profile {
  id: string;
  display_name: string;
  avatar_url?: string | null;
  phone?: string | null;
  email?: string | null;
  gender?: Gender | null;
  student_verified: boolean;
  university: string;
  bio?: string | null;
  rating_average: number;
  rating_count: number;
  passenger_rating_average?: number;
  passenger_rating_count?: number;
  is_admin?: boolean;
  account_role?: AccountRole;
  created_at: string;
  updated_at: string;
}

export type VehicleType = 'Motor' | 'Mobil';

export interface Vehicle {
  id: string;
  owner_id: string;
  type: VehicleType;
  brand: string;
  model: string;
  color: string;
  license_plate: string;
  capacity: number;
  created_at: string;
  updated_at: string;
}

export interface ServiceCategory {
  id: string;
  slug: 'ride' | 'titip_barang' | 'titip_makanan' | string;
  name: string;
  description?: string | null;
  active: boolean;
  created_at: string;
  updated_at: string;
}

export type ListingStatus = 'active' | 'completed' | 'cancelled';

export interface ServiceListing {
  id: string;
  provider_id: string;
  category_id: string;
  vehicle_id?: string | null;
  title: string;
  description?: string | null;
  origin: string;
  destination: string;
  origin_lat?: number | null;
  origin_lng?: number | null;
  destination_lat?: number | null;
  destination_lng?: number | null;
  scheduled_at: string;
  price: number;
  capacity: number;
  available_capacity: number;
  passenger_preference?: PassengerPreference;
  is_sample?: boolean;
  is_request_match?: boolean;
  status: ListingStatus;
  created_at: string;
  updated_at: string;

  // Joined fields
  provider?: Profile;
  vehicle?: Vehicle;
  category?: ServiceCategory;
}

export type OrderStatus = 'pending' | 'accepted' | 'rejected' | 'cancelled' | 'completed';

export interface RideRequestOffer {
  id: string;
  request_id: string;
  driver_id: string;
  vehicle_id: string;
  price: number;
  note: string;
  driver?: Pick<Profile, 'display_name' | 'rating_average' | 'rating_count'>;
  vehicle?: Pick<Vehicle, 'type' | 'brand' | 'model'>;
}

export interface RideRequest {
  id: string;
  passenger_id: string;
  origin: string;
  destination: string;
  origin_lat: number;
  origin_lng: number;
  destination_lat: number;
  destination_lng: number;
  scheduled_at: string;
  seats: number;
  budget: number;
  note: string;
  status: 'open' | 'matched' | 'cancelled';
  booking_id: string | null;
  selected_offer_id: string | null;
  offers: RideRequestOffer[];
}

export interface ServiceOrder {
  id: string;
  listing_id: string;
  customer_id: string;
  quantity: number;
  total_price: number;
  status: OrderStatus;
  note?: string | null;
  passenger_gender?: Gender | null;
  pickup_label?: string | null;
  pickup_lat?: number | null;
  pickup_lng?: number | null;
  driver_en_route_at?: string | null;
  driver_arrived_at?: string | null;
  passenger_ready_at?: string | null;
  ride_started_at?: string | null;
  created_at: string;
  updated_at: string;

  // Joined fields
  listing?: ServiceListing;
  customer?: Profile;
  provider?: Profile;
  has_rated?: boolean;
}

export interface SharedLocation {
  role: 'driver' | 'passenger';
  lat: number;
  lng: number;
  updated_at: string;
}

export interface Rating {
  id: string;
  order_id: string;
  from_user_id: string;
  to_user_id: string;
  rating: number; // 1-5
  review?: string | null;
  created_at: string;

  // Joined fields
  from_user?: Profile;
  to_user?: Profile;
}

export type ReportReason = 
  | 'Perilaku tidak sesuai'
  | 'Informasi palsu'
  | 'Penipuan'
  | 'Pelecehan'
  | 'Pengemudi berbahaya'
  | 'Lainnya';

export type ReportStatus = 'pending' | 'reviewed' | 'resolved' | 'dismissed';

export interface Report {
  id: string;
  reporter_id: string;
  reported_user_id?: string | null;
  listing_id?: string | null;
  order_id?: string | null;
  reason: ReportReason | string;
  description?: string | null;
  status: ReportStatus;
  created_at: string;
  updated_at: string;

  // Joined fields
  reporter?: Profile;
  reported_user?: Profile;
  listing?: ServiceListing;
}
