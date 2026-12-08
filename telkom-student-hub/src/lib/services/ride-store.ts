'use client';

import { bandungDate } from '@/lib/ride-options';
import { exactPlace, mapDistanceMeters, mapPoint, type MapPoint, type PickupPoint } from '@/lib/map-places';
import { createClient } from '@/lib/supabase/client';
import type { Gender, Report, ReportStatus, RideRequest, ServiceListing, ServiceOrder, SharedLocation, Vehicle } from '@/types/database';

const PUBLIC_PROFILE = 'id,display_name,avatar_url,student_verified,university,rating_average,rating_count,gender,created_at,updated_at';
const PUBLIC_VEHICLE = 'id,owner_id,type,brand,model,color,capacity,created_at,updated_at';
const RIDE_DETAILS = '*,provider:profiles!service_listings_provider_id_fkey(' + PUBLIC_PROFILE + '),vehicle:vehicles!service_listings_vehicle_id_fkey(' + PUBLIC_VEHICLE + ')';
const ORDER_DETAILS = '*,listing:service_listings!service_orders_listing_id_fkey(' + RIDE_DETAILS + '),customer:profiles!service_orders_customer_id_fkey(' + PUBLIC_PROFILE + '),ratings!ratings_order_id_fkey(id)';

type NewListing = Omit<ServiceListing, 'id' | 'created_at' | 'updated_at' | 'status' | 'available_capacity' | 'category_id' | 'provider' | 'vehicle' | 'category' | 'is_sample' | 'is_request_match'>;
type RideFilters = { origin?: string; destination?: string; date?: string; gender?: string };

function client() {
  const supabase = createClient();
  if (!supabase) throw new Error('Konfigurasi Supabase belum lengkap.');
  return supabase;
}

async function checked<T>(request: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<T> {
  const { data, error } = await request;
  if (error) throw new Error(error.message);
  return data as T;
}

export function activeRide(ride: ServiceListing) {
  return ride.status === 'active' && Date.parse(ride.scheduled_at) > Date.now();
}

export function filterRides(listings: ServiceListing[], filters: RideFilters) {
  const originPin = exactPlace(filters.origin ?? '');
  const destinationPin = exactPlace(filters.destination ?? '');
  function matches(query: string | undefined, label: string, pin: MapPoint | null, point: MapPoint | null) {
    return label.toLowerCase().includes(query?.trim().toLowerCase() ?? '') ||
      (pin && point && mapDistanceMeters(pin, point) <= 250);
  }
  return listings.filter((ride) =>
    matches(filters.origin, ride.origin, originPin, mapPoint(ride.origin_lat, ride.origin_lng)) &&
    matches(filters.destination, ride.destination, destinationPin, mapPoint(ride.destination_lat, ride.destination_lng)) &&
    (!filters.date || bandungDate(ride.scheduled_at) === filters.date) &&
    (!filters.gender || ride.provider?.gender === filters.gender)
  );
}

async function remoteOrders(query: PromiseLike<{ data: unknown; error: { message: string } | null }>) {
  const orders = await checked<Array<ServiceOrder & { ratings?: { id: string }[] }>>(query);
  return orders.map(({ ratings, ...order }) => ({
    ...order, provider: order.listing?.provider, has_rated: Boolean(ratings?.length),
  }));
}

export interface BookingPositionEvent {
  user_id: string;
  lat: number;
  lng: number;
  updated_at: string;
  is_sharing: boolean;
}

export const RideStore = {
  async getListings(admin = false): Promise<ServiceListing[]> {
    const query = client().from('service_listings').select(RIDE_DETAILS).order('scheduled_at').limit(150);
    return checked(admin ? query : query.eq('is_request_match', false).eq('status', 'active').gt('scheduled_at', new Date().toISOString()));
  },

  async getNearbyRides(point: MapPoint, radiusKm: number): Promise<ServiceListing[]> {
    return checked(client().rpc('nearby_rides', {
      latitude: point.lat, longitude: point.lng, radius_m: Math.round(radiusKm * 1000),
    }).eq('is_request_match', false).select(RIDE_DETAILS));
  },

  async getRideRequests(userId: string, mode: 'mine' | 'board'): Promise<RideRequest[]> {
    const query = client().from('ride_requests').select(
      'id,passenger_id,origin,destination,origin_lat,origin_lng,destination_lat,destination_lng,scheduled_at,seats,budget,note,status,booking_id,selected_offer_id,' +
      'offers:ride_request_offers!ride_request_offers_request_id_fkey(id,request_id,driver_id,vehicle_id,price,note,' +
      'driver:profiles!ride_request_offers_driver_fkey(display_name,rating_average,rating_count),vehicle:vehicles(type,brand,model))',
    ).limit(80);
    return checked(mode === 'mine'
      ? query.eq('passenger_id', userId).order('created_at', { ascending: false })
      : query.neq('passenger_id', userId).order('scheduled_at', { ascending: false }));
  },

  async postRideRequest(input: {
    origin: PickupPoint; destination: PickupPoint; departure: string; seats: number;
    budget: number; note: string; gender: Gender | null;
  }): Promise<string> {
    return checked(client().rpc('post_ride_request', {
      pickup_label: input.origin.label, pickup_lat: input.origin.lat, pickup_lng: input.origin.lng,
      dropoff_label: input.destination.label, dropoff_lat: input.destination.lat, dropoff_lng: input.destination.lng,
      departure: input.departure, seat_count: input.seats, budget_per_seat: input.budget,
      request_note: input.note, gender_choice: input.gender,
    }));
  },

  async submitRideOffer(requestId: string, vehicleId: string, price: number, note: string) {
    return checked<string>(client().rpc('submit_ride_offer', {
      target_request: requestId, offered_vehicle: vehicleId, price_per_seat: price, offer_note: note,
    }));
  },

  async acceptRideOffer(requestId: string, offerId: string, price: number) {
    return checked<string>(client().rpc('accept_ride_offer', {
      target_request: requestId, target_offer: offerId, displayed_price: price,
    }));
  },

  async cancelRideRequest(requestId: string) {
    await checked(client().rpc('cancel_ride_request', { target_request: requestId }));
  },

  async getListingById(id: string): Promise<ServiceListing | null> {
    return checked(client().from('service_listings').select(RIDE_DETAILS).eq('id', id).maybeSingle());
  },

  async createListing(listing: NewListing): Promise<void> {
    const supabase = client();
    const category = await checked<{ id: string }>(supabase.from('service_categories').select('id').eq('slug', 'ride').eq('active', true).single());
    await checked(supabase.from('service_listings').insert({
      ...listing, category_id: category.id, available_capacity: listing.capacity,
    }));
  },

  async getActivity(userId: string) {
    const supabase = client();
    const [bookings, listings, incoming] = await Promise.all([
      remoteOrders(supabase.from('service_orders').select(ORDER_DETAILS).eq('customer_id', userId).order('created_at', { ascending: false })),
      checked<ServiceListing[]>(supabase.from('service_listings').select(RIDE_DETAILS).eq('provider_id', userId).order('scheduled_at', { ascending: false })),
      remoteOrders(supabase.from('service_orders').select(ORDER_DETAILS).eq('provider_id', userId).order('created_at', { ascending: false })),
    ]);
    return { bookings, listings, incoming };
  },

  async countPendingRequests(userId: string): Promise<number> {
    const { count, error } = await client().from('service_orders').select('id', { count: 'exact', head: true })
      .eq('provider_id', userId).eq('status', 'pending');
    if (error) throw new Error(error.message);
    return count ?? 0;
  },

  watchRideOrders(userId: string, onChange: () => void, onRequest: (id: string) => void, onConnection: (online: boolean) => void) {
    const supabase = client();
    const provider = 'provider_id=eq.' + userId;
    const customer = 'customer_id=eq.' + userId;
    const channel = supabase.channel('ride-orders:' + userId + ':' + crypto.randomUUID())
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'service_orders', filter: provider }, ({ new: order }) => {
        if (order.status === 'pending') onRequest(order.id);
        onChange();
      })
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'service_orders', filter: provider }, onChange)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'service_orders', filter: customer }, onChange)
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'service_orders', filter: customer }, onChange)
      .subscribe((status) => onConnection(status === 'SUBSCRIBED'));
    return () => { void supabase.removeChannel(channel); };
  },

  async createOrder(rideId: string, quantity: number, note: string, gender: Gender | null, pickup: MapPoint & { label: string }): Promise<string> {
    if (!mapPoint(pickup.lat, pickup.lng) || !pickup.label.trim() || pickup.label.length > 160) throw new Error('Pilih titik jemput yang valid.');
    return checked(client().rpc('book_ride_with_pickup', {
      ride_id: rideId, seats: quantity, booking_note: note, gender_choice: gender,
      meet_label: pickup.label, meet_lat: pickup.lat, meet_lng: pickup.lng,
    }));
  },

  async getCurrentBooking(): Promise<ServiceOrder | null> {
    const query = client().from('service_orders').select(ORDER_DETAILS).in('status', ['accepted', 'pending'])
      .order('status').order('updated_at', { ascending: false }).limit(1);
    const [order] = await remoteOrders(query);
    return order ?? null;
  },

  async getBooking(id: string): Promise<ServiceOrder | null> {
    const [order] = await remoteOrders(client().from('service_orders').select(ORDER_DETAILS).eq('id', id));
    return order ?? null;
  },

  watchBooking(id: string, onOrder: () => void, onPosition: (position: BookingPositionEvent) => void, onConnection: (online: boolean) => void) {
    const supabase = client();
    const filter = 'booking_id=eq.' + id;
    const channel = supabase.channel('coordination:' + id + ':' + crypto.randomUUID())
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'service_orders', filter: 'id=eq.' + id }, onOrder)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'booking_locations', filter }, (change) => onPosition(change.new as unknown as BookingPositionEvent))
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'booking_locations', filter }, (change) => onPosition(change.new as unknown as BookingPositionEvent))
      .subscribe((status) => onConnection(status === 'SUBSCRIBED'));
    return () => { void supabase.removeChannel(channel); };
  },

  async confirmPickup(id: string) {
    await checked(client().rpc('confirm_pickup_presence', { booking_id: id }));
  },

  async startRide(id: string) {
    await checked(client().rpc('start_booked_ride', { booking_id: id }));
  },

  async getBookingLocations(id: string): Promise<SharedLocation[]> {
    return checked(client().rpc('read_booking_locations', { target_booking: id }));
  },

  async shareBookingLocation(id: string, point: MapPoint | null, sessionId: string): Promise<boolean> {
    return checked(client().rpc('share_booking_location', {
      target_booking: id, latitude: point?.lat ?? null, longitude: point?.lng ?? null, session_id: sessionId,
    }));
  },

  async updateOrderStatus(orderId: string, status: ServiceOrder['status']): Promise<void> {
    await checked(client().rpc('set_ride_order_status', { booking_id: orderId, next_status: status }));
  },

  async closeRide(id: string, status: 'cancelled' | 'completed'): Promise<void> {
    await checked(client().rpc('close_ride', { ride_id: id, next_status: status }));
  },

  async getVehicles(ownerId: string): Promise<Vehicle[]> {
    return checked(client().from('vehicles').select(PUBLIC_VEHICLE).eq('owner_id', ownerId));
  },

  async addVehicle(vehicle: Omit<Vehicle, 'id' | 'created_at' | 'updated_at'>): Promise<void> {
    await checked(client().from('vehicles').insert(vehicle));
  },

  async submitRating(orderId: string, rating: number, review: string): Promise<void> {
    await checked(client().rpc('rate_ride', { booking_id: orderId, stars: rating, review_text: review }));
  },

  async submitReport(reporterId: string, reason: string, description?: string, reportedUserId?: string, listingId?: string) {
    await checked(client().from('reports').insert({ reporter_id: reporterId, reason, description, reported_user_id: reportedUserId, listing_id: listingId }));
  },

  async reportBooking(bookingId: string, reason: string, description: string): Promise<string> {
    return checked(client().rpc('report_ride_order', { booking_id: bookingId, report_reason: reason, report_description: description }));
  },

  async getBookingReport(bookingId: string, reporterId: string): Promise<Pick<Report, 'id' | 'status'> | null> {
    return checked(client().from('reports').select('id,status').eq('order_id', bookingId).eq('reporter_id', reporterId)
      .order('created_at', { ascending: false, nullsFirst: false }).order('id').limit(1).maybeSingle());
  },

  async getReports(): Promise<Report[]> {
    return checked(client().from('reports').select('*').order('created_at', { ascending: false }).limit(150));
  },

  async updateReport(id: string, status: ReportStatus) {
    await checked(client().rpc('set_report_status', { report_id: id, next_status: status }));
  },
};
