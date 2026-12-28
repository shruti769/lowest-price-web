// Auth (phone OTP via the same edge functions), loyalty, wishlist, orders.
import { supabase } from './supabase';

export const PHONE_COUNTRIES = {
  SG: { label: 'Singapore', code: '+65', length: 8, placeholder: '91234567', flag: '/img/singapore.svg' },
  IN: { label: 'India', code: '+91', length: 10, placeholder: '9876543210', flag: '/img/india.svg' },
};

export function toAuthPhone(input, country) {
  const digits = input.replace(/\D/g, '');
  const valid = country === 'IN' ? /^[6-9]\d{9}$/.test(digits) : /^\d{8}$/.test(digits);
  return valid ? PHONE_COUNTRIES[country].code + digits : null;
}

const otpMessages = {
  invalid_phone: 'Enter a valid phone number with country code.',
  invalid_otp: 'The code is incorrect or expired. Try again or request a new code.',
  rate_limited: 'Too many attempts. Please wait before trying again.',
  captcha_required: 'Security verification is required. Please contact support.',
  sms_unavailable: 'SMS could not be sent. Please try later or contact support.',
  configuration_error: 'Phone sign-in is not configured. Please contact support.',
  verification_unavailable: 'Unable to complete sign-in. Please try again.',
  network_error: 'Connection interrupted. Please wait a minute and try again.',
};

async function invokeOtp(name, body) {
  const { data, error } = await supabase.functions.invoke(name, { body });
  if (error) {
    let code;
    try { code = (await error.context?.json())?.error?.code; } catch { /* non-JSON */ }
    throw new Error(code && otpMessages[code] ? otpMessages[code] : 'Unable to reach phone sign-in. Check your connection and try again.');
  }
  if (!data?.success) throw new Error('Unable to complete phone sign-in. Please try again.');
  return data;
}

export const sendPhoneOtp = (phone) => invokeOtp('send-otp', { phone });

export async function verifyPhoneOtp(phone, code) {
  const data = await invokeOtp('verify-otp', { phone, code });
  if (typeof data.session?.access_token !== 'string' || typeof data.session?.refresh_token !== 'string')
    throw new Error('Unable to complete sign-in. Please request a new code.');
  const { data: auth, error } = await supabase.auth.setSession(data.session);
  if (error || !auth.session) throw new Error('Could not save your login session. Please sign in again.');
  return auth.session;
}

// ---- customer profile ----
// Saved on the signed-in user's own auth metadata (the only profile store a customer may write).
// A database trigger copies full_name / contact_email into public.profiles so admins see them.
// The login email itself is never changed here (that would start an email-change confirmation).
export const GENDERS = ['Male', 'Female', 'Prefer not to say'];

/** Contact number: the one saved in Edit profile (app or website), else the number used to sign in. */
export function contactPhone(user) {
  const saved = String(user?.user_metadata?.phone ?? '').trim();
  if (saved) return saved;
  return user?.phone ? `+${user.phone.replace(/^\+/, '')}` : '';
}

export function profileFromUser(user) {
  const m = user?.user_metadata ?? {};
  const fullName = (m.full_name || m.fullName || '').trim();
  if (!fullName) return null;
  return {
    fullName,
    email: m.contact_email || user?.email || '',
    dateOfBirth: m.date_of_birth || '',
    gender: m.gender || '',
    marketingOptIn: Boolean(m.marketing_opt_in),
  };
}

export const isProfileComplete = (p) => Boolean(p?.fullName && p?.email && p?.dateOfBirth && p?.phoneNumber);

export async function saveProfileDetails({ fullName, email, dateOfBirth, gender, marketingOptIn, phoneNumber }) {
  const { data, error } = await supabase.auth.updateUser({
    data: {
      full_name: fullName.trim(),
      contact_email: email.trim(),
      date_of_birth: dateOfBirth,
      gender: gender || null,
      marketing_opt_in: Boolean(marketingOptIn),
      // Same metadata key as the app's Edit profile, so the app, website and admin show one number.
      ...(phoneNumber === undefined ? {} : { phone: phoneNumber.trim() || null }),
    },
  });
  if (error) throw new Error(error.message || 'Could not save your details. Please try again.');
  return data.user;
}

// Shared checks for the "About you" and edit-profile forms. Returns an error message or ''.
export function validateProfile({ fullName, email, dateOfBirth, phoneNumber }) {
  if (!fullName.trim()) return 'Enter your full name.';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return 'Enter a valid email address.';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth || '')) return 'Enter your date of birth.';
  if (phoneNumber?.trim() && !/^\+?[\d\s-]{8,16}$/.test(phoneNumber.trim())) return 'Enter a valid phone number.';
  const dob = new Date(`${dateOfBirth}T00:00:00`);
  if (Number.isNaN(dob.getTime()) || dob > new Date() || dob.getFullYear() < 1900) return 'Enter a valid date of birth.';
  return '';
}

// ---- loyalty + server-side checkout quote ----
// ---- LP Wallet: store credit kept on the server (same RPC the app reads) ----
export const WALLET_TITLES = {
  TOP_UP: 'Wallet top up',
  REFUND: 'Refund',
  CREDIT: 'Credit from LP Mart',
  ADJUSTMENT: 'Balance adjustment',
  SPEND: 'Used at checkout',
};

export async function fetchLpWallet() {
  const { data, error } = await supabase.rpc('get_lp_wallet');
  if (error) throw new Error('Could not load your wallet. Check your connection and try again.');
  return {
    balance: Number(data?.balance ?? 0),
    transactions: (data?.transactions ?? []).map((t) => ({ ...t, amount: Number(t.amount) })),
  };
}

// ---- profile photo: same bucket and account field as the app ----
const AVATAR_BUCKET = 'avatars';
export const avatarUrlOf = (user) => {
  const url = String(user?.user_metadata?.avatar_url ?? '');
  return /^https:\/\//.test(url) ? url : '';
};

export async function uploadProfilePhoto(userId, file) {
  const contentType = ['image/png', 'image/webp'].includes(file.type) ? file.type : 'image/jpeg';
  const ext = contentType === 'image/png' ? 'png' : contentType === 'image/webp' ? 'webp' : 'jpg';
  const path = `${userId}/avatar-${Date.now()}.${ext}`;
  const { error } = await supabase.storage.from(AVATAR_BUCKET).upload(path, file, { contentType, upsert: false });
  if (error) throw new Error('Could not upload your photo. Check your connection and try again.');
  const url = supabase.storage.from(AVATAR_BUCKET).getPublicUrl(path).data.publicUrl;
  const { error: saveError } = await supabase.auth.updateUser({ data: { avatar_url: url } });
  if (saveError) {
    await supabase.storage.from(AVATAR_BUCKET).remove([path]).catch(() => undefined);
    throw new Error('Could not save your photo. Check your connection and try again.');
  }
  // Clean up older photos; a failure here only leaves an unused file behind.
  const { data: files } = await supabase.storage.from(AVATAR_BUCKET).list(userId);
  const old = (files ?? []).map((f) => `${userId}/${f.name}`).filter((p) => p !== path);
  if (old.length) await supabase.storage.from(AVATAR_BUCKET).remove(old).catch(() => undefined);
  return url;
}

export async function fetchLoyaltyWallet() {
  const { data, error } = await supabase.rpc('get_loyalty_wallet');
  if (error) throw error;
  return data;
}

export async function quoteRetail(items, pickup, voucher, points, tip, slot = '') {
  const delivery = !pickup && slot;
  const { data, error } = await supabase.rpc(delivery ? 'quote_delivery_order' : 'quote_retail_order', {
    p_items: items.map(({ id, quantity }) => ({ id, quantity })),
    ...(delivery ? { p_slot: slot, p_wholesale: false } : { p_pickup: pickup }),
    p_voucher: voucher,
    p_points: points,
    p_tip: tip,
  });
  if (error) {
    if (error.code === '42501') throw new Error('Could not verify checkout access. Please sign in again.');
    throw new Error(error.message);
  }
  return data;
}

// ---- wishlist ----
export async function fetchWishlistIds(userId) {
  const { data, error } = await supabase.from('wishlists').select('product_id').eq('user_id', userId).order('created_at', { ascending: false });
  if (error) throw error;
  return (data ?? []).map((r) => r.product_id);
}
export async function setWishlisted(userId, productId, on) {
  const q = on
    ? supabase.from('wishlists').upsert({ user_id: userId, product_id: productId }, { onConflict: 'user_id,product_id', ignoreDuplicates: true })
    : supabase.from('wishlists').delete().eq('user_id', userId).eq('product_id', productId);
  const { error } = await q;
  if (error) throw error;
}

// ---- orders (same tables the app reads) ----
const retailStatus = (s) => (s === 'COMPLETED' ? 'DELIVERED' : ['CANCELLED', 'REFUNDED'].includes(s) ? 'CANCELLED' : 'ACTIVE');

// Hides a finished order from the customer's own history (app and website); the store keeps its record.
export async function hideMyOrder(order) {
  const kind = order.retailOrderId ? 'RETAIL' : order.wholesaleOrderId ? 'WHOLESALE' : 'PICKUP';
  const id = order.retailOrderId ?? order.wholesaleOrderId ?? order.bookingId;
  const { error } = await supabase.rpc('hide_customer_order', { p_kind: kind, p_id: id });
  if (error) throw new Error(error.message || 'Could not delete the order.');
}

export async function fetchMyOrders(userId) {
  const [pickup, wholesale, retail] = await Promise.all([
    supabase.from('pickup_orders').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    supabase.from('wholesale_orders').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
    supabase.from('retail_orders').select('*').eq('user_id', userId).order('created_at', { ascending: false }),
  ]);
  const failed = [retail, pickup, wholesale].filter((r) => r.error).length;
  if (failed === 3) throw new Error('Could not load your orders.');
  const out = [];
  if (!retail.error)
    out.push(...(retail.data ?? []).filter((r) => !r.customer_hidden_at).map((r) => ({ ...r.order_snapshot, key: `RT-${r.id}`, kind: 'retail', rawStatus: r.status, retailOrderId: r.id, placedAt: r.created_at, status: retailStatus(r.status) })));
  if (!pickup.error)
    out.push(...(pickup.data ?? [])
      .filter((r) => !r.customer_hidden_at && !r.order_snapshot?.wholesale && !r.request_key?.startsWith('retail:'))
      .map((r) => ({ ...r.order_snapshot, key: `PK-${r.id}`, kind: 'pickup', bookingId: r.id, rawStatus: r.status, placedAt: r.created_at, status: r.status === 'CANCELLED' ? 'CANCELLED' : r.status === 'COLLECTED' ? 'DELIVERED' : 'ACTIVE' })));
  if (!wholesale.error)
    out.push(...(wholesale.data ?? []).filter((r) => !r.customer_hidden_at).map((r) => ({ ...r.order_snapshot, key: `WH-${r.id}`, kind: 'wholesale', wholesaleOrderId: r.id, rawStatus: r.status, placedAt: r.created_at, itemCount: (r.order_snapshot?.items ?? []).reduce((n, i) => n + i.quantity, 0), status: ['CANCELLED', 'REJECTED'].includes(r.status) ? 'CANCELLED' : ['COLLECTED', 'DELIVERED'].includes(r.status) ? 'DELIVERED' : 'ACTIVE' })));
  const sorted = out.sort((a, b) => new Date(b.placedAt) - new Date(a.placedAt));
  // Some lists failed: the page says so (with Retry) instead of showing a shorter list as complete.
  sorted.incomplete = failed > 0;
  return sorted;
}

export async function fetchRetailOrder(id) {
  const { data, error } = await supabase.from('retail_orders').select('*').eq('id', id).single();
  if (error) throw error;
  return data;
}

export async function fetchWholesaleOrder(id) {
  const { data, error } = await supabase.from('wholesale_orders').select('*').eq('id', id).single();
  if (error) throw error;
  return data;
}

export async function fetchPickupOrder(id) {
  const { data, error } = await supabase.from('pickup_orders').select('*').eq('id', id).single();
  if (error) throw error;
  return data;
}

// Store pickup paid in cash: the server stores 'Cash at pickup' (older orders say 'Cash on delivery').
export const isCash = (method) => /cash/i.test(method ?? '');
export const paymentLabel = (snap, paid) =>
  (isCash(snap?.paidWith) && snap?.fulfillmentMode === 'STORE_PICKUP' ? (paid ? 'Cash at pickup' : 'Pay at pickup') : snap?.paidWith ?? '');

export async function cancelRetailOrder(id) {
  const { error } = await supabase.rpc('manage_retail_order', { p_id: id, p_action: 'CANCEL' });
  if (error) throw error;
}

// Wholesale orders waiting for the store, and store pickup bookings the store has not started on.
export async function cancelMyOrder(kind, id) {
  const { error } = await supabase.rpc('cancel_my_order', { p_kind: kind, p_id: id });
  if (error) throw new Error(error.message || 'Could not cancel the order. Please try again.');
}

export async function bookOrder({ requestKey, order, voucher, points, pickup }) {
  const { data, error } = await supabase.rpc(pickup ? 'book_retail_order' : 'book_delivery_order', {
    p_request_key: requestKey,
    p_order: order,
    p_voucher: voucher,
    p_points: points,
    ...(pickup ? { p_hub_id: pickup.hubId, p_pickup_at: pickup.pickupAt, p_asap: pickup.asap } : { p_wholesale: false }),
  });
  if (error) throw new Error(error.message);
  return data;
}
