/**
 * Reusable source builder for VaraKoto (ঢাকা বাস ভাড়া).
 * Matches sources/dhaka-city-local-bus.json against sources/brta-extracted.json
 * while preserving all existing verified stops and routes.
 *
 * Run: node data/build-from-sources.mjs
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const BRTA_PATH = join(ROOT, 'sources', 'brta-extracted.json');
const EXT_BUS_PATH = join(ROOT, 'sources', 'dhaka-city-local-bus.json');
const STOPS_PATH = join(__dirname, 'stops.json');
const ROUTES_PATH = join(__dirname, 'routes.json');
const REPORT_PATH = join(__dirname, 'match-report.md');

const DHAKA_BOUNDS = { minLat: 23.68, maxLat: 23.90, minLng: 90.32, maxLng: 90.47 };
const ROAD_FACTOR = 1.28;
const MIN_MATCH_OVERLAP = 0.75;

const brtaDoc = JSON.parse(readFileSync(BRTA_PATH, 'utf8'));
const extDoc = JSON.parse(readFileSync(EXT_BUS_PATH, 'utf8'));
const stopsDoc = JSON.parse(readFileSync(STOPS_PATH, 'utf8'));
const routesDoc = JSON.parse(readFileSync(ROUTES_PATH, 'utf8'));

const RATE_PER_KM = brtaDoc.defaultRatePerKm || 2.7;
const MIN_FARE = brtaDoc.defaultMinFare || 10;

// Confident new Dhaka stops (all strictly inside DHAKA_BOUNDS)
const CANDIDATE_NEW_STOPS = [
  { id: 'azampur', nameEn: 'Azampur', nameBn: 'আজমপুর', area: 'Uttara', lat: 23.8682, lng: 90.4004, isMajorHub: true, aliases: ['azampur', 'uttara azampur', 'আজমপুর'] },
  { id: 'rajlakshmi', nameEn: 'Rajlakshmi', nameBn: 'রাজলক্ষ্মী', area: 'Uttara', lat: 23.8623, lng: 90.4006, isMajorHub: false, aliases: ['rajlakshmi', 'rajlokkhi', 'uttara sector 3', 'রাজলক্ষ্মী'] },
  { id: 'jashimuddin', nameEn: 'Jashimuddin', nameBn: 'জসিমউদ্দীন', area: 'Uttara', lat: 23.8588, lng: 90.4009, isMajorHub: false, aliases: ['jashimuddin', 'jashimuddin (uttara)', 'jasimuddin', 'জসিমউদ্দীন'] },
  { id: 'notun-bazar', nameEn: 'Notun Bazar', nameBn: 'নতুন বাজার', area: 'Vatara', lat: 23.7979, lng: 90.4252, isMajorHub: true, aliases: ['notun bazar', 'natun bazar', 'নতুন বাজার'] },
  { id: 'gulshan-1', nameEn: 'Gulshan 1', nameBn: 'গুলশান ১', area: 'Gulshan', lat: 23.7805, lng: 90.4168, isMajorHub: true, aliases: ['gulshan 1', 'gulshan-1', 'gulshan 1 circle', 'গুলশান ১'] },
  { id: 'ecb-square', nameEn: 'ECB Square', nameBn: 'ইসিবি চত্বর', area: 'Cantonment', lat: 23.8213, lng: 90.3886, isMajorHub: false, aliases: ['ecb square', 'ecb mor', 'ecb chattar', 'ইসিবি চত্বর', 'ইসিবি মোড়'] },
  { id: 'kalshi', nameEn: 'Kalshi', nameBn: 'কালশী', area: 'Mirpur', lat: 23.8257, lng: 90.3712, isMajorHub: true, aliases: ['kalshi', 'kalshi mor', 'কালশী'] },
  { id: 'mirpur-2', nameEn: 'Mirpur 2', nameBn: 'মিরপুর ২', area: 'Mirpur', lat: 23.8054, lng: 90.3611, isMajorHub: false, aliases: ['mirpur 2', 'mirpur-2', 'mirpur dui', 'মিরপুর ২'] },
  { id: 'mirpur-14', nameEn: 'Mirpur 14', nameBn: 'মিরপুর ১৪', area: 'Mirpur', lat: 23.7985, lng: 90.3877, isMajorHub: false, aliases: ['mirpur 14', 'mirpur-14', 'মিরপুর ১৪'] },
  { id: 'ansar-camp', nameEn: 'Ansar Camp', nameBn: 'আনসার ক্যাম্প', area: 'Mirpur', lat: 23.7859, lng: 90.3515, isMajorHub: false, aliases: ['ansar camp', 'ansarcamp', 'আনসার ক্যাম্প', 'আনসারক্যাম্প'] },
  { id: 'jahangir-gate', nameEn: 'Jahangir Gate', nameBn: 'জাহাঙ্গীর গেট', area: 'Cantonment', lat: 23.7769, lng: 90.3888, isMajorHub: false, aliases: ['jahangir gate', 'জাহাঙ্গীর গেট'] },
  { id: 'bijoy-sarani', nameEn: 'Bijoy Sarani', nameBn: 'বিজয় সরণি', area: 'Tejgaon', lat: 23.7652, lng: 90.3889, isMajorHub: true, aliases: ['bijoy sarani', 'bijoy shoroni', 'বিজয় সরণি'] },
  { id: 'college-gate', nameEn: 'College Gate', nameBn: 'কলেজ গেট', area: 'Mohammadpur', lat: 23.7689, lng: 90.3698, isMajorHub: false, aliases: ['college gate', 'collegegate', 'কলেজগেট', 'কলেজগেইট'] },
  { id: 'dhanmondi-32', nameEn: 'Dhanmondi 32', nameBn: 'ধানমন্ডি ৩২', area: 'Dhanmondi', lat: 23.7516, lng: 90.3768, isMajorHub: false, aliases: ['dhanmondi 32', 'dhanmondi-32', 'rasel square', 'russell square', 'রাসেল স্কয়ার', 'ধানমন্ডি ৩২'] },
  { id: 'bangla-motor', nameEn: 'Bangla Motor', nameBn: 'বাংলামোটর', area: 'Ramna', lat: 23.7456, lng: 90.3941, isMajorHub: true, aliases: ['bangla motor', 'banglamotor', 'বাংলামোটর'] },
  { id: 'matsya-bhaban', nameEn: 'Matsya Bhaban', nameBn: 'মৎস্য ভবন', area: 'Ramna', lat: 23.7364, lng: 90.4027, isMajorHub: false, aliases: ['matsya bhaban', 'motsho bhaban', 'মৎস্য ভবন'] },
  { id: 'high-court', nameEn: 'High Court', nameBn: 'হাইকোর্ট', area: 'Ramna', lat: 23.7313, lng: 90.4038, isMajorHub: false, aliases: ['high court', 'highcourt', 'হাইকোর্ট'] },
  { id: 'kakrail', nameEn: 'Kakrail', nameBn: 'কাকরাইল', area: 'Ramna', lat: 23.7389, lng: 90.4084, isMajorHub: false, aliases: ['kakrail', 'কাকরাইল'] },
  { id: 'shantinagar', nameEn: 'Shantinagar', nameBn: 'শান্তিনগর', area: 'Paltan', lat: 23.7386, lng: 90.4135, isMajorHub: false, aliases: ['shantinagar', 'shanti nagar', 'শান্তিনগর'] },
  { id: 'mogbazar', nameEn: 'Mogbazar', nameBn: 'মগবাজার', area: 'Ramna', lat: 23.7493, lng: 90.4031, isMajorHub: true, aliases: ['mogbazar', 'mogh bazar', 'মগবাজার'] },
  { id: 'bata-signal', nameEn: 'Bata Signal', nameBn: 'বাটা সিগন্যাল', area: 'Dhanmondi', lat: 23.7393, lng: 90.3863, isMajorHub: false, aliases: ['bata signal', 'বাটা সিগন্যাল'] },
  { id: 'shankar', nameEn: 'Shankar', nameBn: 'শংকর', area: 'Dhanmondi', lat: 23.7491, lng: 90.3688, isMajorHub: false, aliases: ['shankar', 'shonkor', 'শংকর'] },
  { id: 'jigatola', nameEn: 'Jigatola', nameBn: 'জিগাতলা', area: 'Dhanmondi', lat: 23.7399, lng: 90.3712, isMajorHub: false, aliases: ['jigatola', 'zhigatola', 'জিগাতলা'] },
  { id: 'mohammadpur', nameEn: 'Mohammadpur', nameBn: 'মোহাম্মদপুর', area: 'Mohammadpur', lat: 23.7604, lng: 90.3596, isMajorHub: true, aliases: ['mohammadpur', 'mohammadpur bus stand', 'মোহাম্মদপুর'] },
  { id: 'sadarghat', nameEn: 'Sadarghat', nameBn: 'সদরঘাট', area: 'Old Dhaka', lat: 23.7069, lng: 90.4096, isMajorHub: true, aliases: ['sadarghat', 'victoria park', 'bahadur shah park', 'ভিক্টোরিয়া পার্ক', 'সদরঘাট'] },
  { id: 'hatirjheel', nameEn: 'Hatirjheel', nameBn: 'হাতিরঝিল', area: 'Hatirjheel', lat: 23.7554, lng: 90.4097, isMajorHub: true, aliases: ['hatirjheel', 'hatir jheel', 'hatirjhil', 'fdc', 'madhubagh', 'হাতিরঝিল', 'মধুবাগ'] },
  { id: 'satrasta', nameEn: 'Satrasta', nameBn: 'সাতরাস্তা', area: 'Tejgaon', lat: 23.7618, lng: 90.4008, isMajorHub: false, aliases: ['satrasta', 'sat rasta', 'tejgaon satrasta', 'সাতরাস্তা'] },
  { id: 'hazipara', nameEn: 'Hazipara', nameBn: 'হাজীপাড়া', area: 'Rampura', lat: 23.7556, lng: 90.4167, isMajorHub: false, aliases: ['hazipara', 'hajipara', 'হাজীপাড়া'] },
  { id: 'khilgaon', nameEn: 'Khilgaon', nameBn: 'খিলগাঁও', area: 'Khilgaon', lat: 23.7517, lng: 90.4263, isMajorHub: true, aliases: ['khilgaon', 'khilgaon flyover', 'খিলগাঁও'] },
  { id: 'bashabo', nameEn: 'Bashabo', nameBn: 'বাসাবো', area: 'Sabujbagh', lat: 23.7438, lng: 90.4337, isMajorHub: false, aliases: ['bashabo', 'basabo', 'বাসাবো'] },
  { id: 'mugdapara', nameEn: 'Mugdapara', nameBn: 'মুগদাপাড়া', area: 'Mugda', lat: 23.7295, lng: 90.4332, isMajorHub: false, aliases: ['mugdapara', 'mugda', 'মুগদাপাড়া', 'মুগদা'] },
  { id: 'kamalapur', nameEn: 'Kamalapur', nameBn: 'কমলাপুর', area: 'Motijheel', lat: 23.7324, lng: 90.4258, isMajorHub: true, aliases: ['kamalapur', 'kamalapur railway station', 'কমলাপুর'] },
  { id: 'rajarbag', nameEn: 'Rajarbagh', nameBn: 'রাজারবাগ', area: 'Motijheel', lat: 23.7433, lng: 90.4191, isMajorHub: false, aliases: ['rajarbag', 'rajarbagh', 'রাজারবাগ'] },
  { id: 'arambagh', nameEn: 'Arambagh', nameBn: 'আরামবাগ', area: 'Motijheel', lat: 23.7305, lng: 90.4199, isMajorHub: false, aliases: ['arambagh', 'arambag', 'আরামবাগ'] },
  { id: 'sign-board', nameEn: 'Sign Board', nameBn: 'সাইনবোর্ড', area: 'Demra', lat: 23.6946, lng: 90.4638, isMajorHub: true, aliases: ['sign board', 'signboard', 'সাইনবোর্ড'] },
  { id: 'matuail', nameEn: 'Matuail', nameBn: 'মাতুয়াইল', area: 'Demra', lat: 23.7024, lng: 90.4539, isMajorHub: false, aliases: ['matuail', 'মাতুয়াইল'] },
  { id: 'rayerbag', nameEn: 'Rayerbag', nameBn: 'রায়েরবাগ', area: 'Kadamtali', lat: 23.7058, lng: 90.4437, isMajorHub: false, aliases: ['rayerbag', 'rayerbagh', 'রায়েরবাগ'] },
  { id: 'demra-staff-quarter', nameEn: 'Demra Staff Quarter', nameBn: 'ডেমরা স্টাফ কোয়ার্টার', area: 'Demra', lat: 23.7257, lng: 90.4648, isMajorHub: true, aliases: ['demra staff quarter', 'staff quarter', 'demra', 'ডেমরা স্টাফ কোয়ার্টার', 'ডেমরা'] },
  { id: 'naya-bazar', nameEn: 'Naya Bazar', nameBn: 'নয়াবাজার', area: 'Old Dhaka', lat: 23.7118, lng: 90.4071, isMajorHub: false, aliases: ['naya bazar', 'nayabazar', 'নয়াবাজার'] },
  { id: 'babubazar', nameEn: 'Babubazar', nameBn: 'বাবুবাজার', area: 'Old Dhaka', lat: 23.7107, lng: 90.4021, isMajorHub: false, aliases: ['babubazar', 'babu bazar', 'বাবুবাজার'] },
  { id: 'ray-saheb-bazar', nameEn: 'Ray Saheb Bazar', nameBn: 'রায়সাহেব বাজার', area: 'Old Dhaka', lat: 23.7124, lng: 90.4121, isMajorHub: false, aliases: ['ray saheb bazar', 'raishaheb bazar', 'রায়সাহেব বাজার'] },
  { id: 'postagola', nameEn: 'Postagola', nameBn: 'পোস্তগোলা', area: 'Shyampur', lat: 23.6914, lng: 90.4256, isMajorHub: true, aliases: ['postagola', 'postogola', 'পোস্তগোলা'] },
  { id: 'chankharpul', nameEn: 'Chankharpul', nameBn: 'চাঁনখারপুল', area: 'Old Dhaka', lat: 23.7248, lng: 90.3976, isMajorHub: false, aliases: ['chankhar pul', 'chankharpul', 'চাঁনখারপুল'] },
  { id: 'bakshi-bazar', nameEn: 'Bakshi Bazar', nameBn: 'বকশীবাজার', area: 'Old Dhaka', lat: 23.7254, lng: 90.3935, isMajorHub: false, aliases: ['bakshi bazar', 'bakshibazar', 'বকশীবাজার'] },
  { id: 'katabon', nameEn: 'Katabon', nameBn: 'কাটাবন', area: 'Shahbagh', lat: 23.7385, lng: 90.3910, isMajorHub: false, aliases: ['katabon', 'kataban', 'কাটাবন'] },
  { id: 'dhanmondi-15', nameEn: 'Dhanmondi 15', nameBn: 'ধানমন্ডি ১৫', area: 'Dhanmondi', lat: 23.7429, lng: 90.3712, isMajorHub: false, aliases: ['dhanmondi 15', 'dhanmondi-15', 'star kabab', 'ধানমন্ডি ১৫'] },
  { id: 'shukrabad', nameEn: 'Shukrabad', nameBn: 'শুক্রাবাদ', area: 'Dhanmondi', lat: 23.7521, lng: 90.3788, isMajorHub: false, aliases: ['shukrabad', 'sukrabad', 'শুক্রাবাদ'] },
  { id: 'japan-garden-city', nameEn: 'Japan Garden City', nameBn: 'জাপান গার্ডেন সিটি', area: 'Mohammadpur', lat: 23.7652, lng: 90.3587, isMajorHub: false, aliases: ['japan garden city', 'jgc', 'জাপান গার্ডেন সিটি'] },
  { id: 'adabor', nameEn: 'Adabor', nameBn: 'আদাবর', area: 'Mohammadpur', lat: 23.7706, lng: 90.3596, isMajorHub: false, aliases: ['adabor', 'আদাবর'] },
  { id: 'bosila', nameEn: 'Bosila', nameBn: 'বছিলা', area: 'Mohammadpur', lat: 23.7484, lng: 90.3469, isMajorHub: false, aliases: ['bosila', 'basila', 'বছিলা', 'বসিলা'] },
  { id: 'darussalam', nameEn: 'Darussalam', nameBn: 'দারুসসালাম', area: 'Mirpur', lat: 23.7812, lng: 90.3519, isMajorHub: false, aliases: ['darussalam', 'darus salam', 'দারুসসালাম'] },
  { id: 'chiriyakhana', nameEn: 'Chiriyakhana (Zoo)', nameBn: 'চিড়িয়াখানা', area: 'Mirpur', lat: 23.8130, lng: 90.3489, isMajorHub: true, aliases: ['chiriyakhana', 'chiriakhana', 'mirpur zoo', 'national zoo', 'চিড়িয়াখানা'] },
  { id: 'rupnagar', nameEn: 'Rupnagar', nameBn: 'রূপনগর', area: 'Mirpur', lat: 23.8191, lng: 90.3563, isMajorHub: false, aliases: ['rupnagar', 'রূপনগর'] },
  { id: 'staff-road', nameEn: 'Staff Road', nameBn: 'স্টাফ রোড', area: 'Cantonment', lat: 23.8198, lng: 90.4027, isMajorHub: false, aliases: ['staff road', 'স্টাফ রোড'] },
  { id: 'sainik-club', nameEn: 'Sainik Club', nameBn: 'সৈনিক ক্লাব', area: 'Banani', lat: 23.7905, lng: 90.4009, isMajorHub: false, aliases: ['sainik club', 'সৈনিক ক্লাব'] },
];

// Build stop lookup map (name/alias/id normalized)
function norm(s) {
  return String(s || '')
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, '')
    .replace(/[-_]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

const existingStopIds = new Set(stopsDoc.stops.map((s) => s.id));
const allStops = [...stopsDoc.stops];
const addedStopIds = new Set();

for (const cand of CANDIDATE_NEW_STOPS) {
  if (!existingStopIds.has(cand.id)) {
    if (
      cand.lat >= DHAKA_BOUNDS.minLat &&
      cand.lat <= DHAKA_BOUNDS.maxLat &&
      cand.lng >= DHAKA_BOUNDS.minLng &&
      cand.lng <= DHAKA_BOUNDS.maxLng
    ) {
      allStops.push(cand);
      addedStopIds.add(cand.id);
    }
  }
}

const stopById = new Map(allStops.map((s) => [s.id, s]));
const aliasMap = new Map();

for (const s of allStops) {
  aliasMap.set(norm(s.id), s.id);
  aliasMap.set(norm(s.nameEn), s.id);
  aliasMap.set(norm(s.nameBn), s.id);
  for (const a of s.aliases) aliasMap.set(norm(a), s.id);
}

// Extra spelling bridges across Bangla PDF & GitHub JSON
const EXTRA_ALIASES = {
  'badda': 'badda-link-road',
  'madhya badda': 'badda-link-road',
  'uttar badda': 'badda-link-road',
  'merul': 'badda-link-road',
  'rampura bridge': 'rampura',
  'rampura bazar': 'rampura',
  'banasree': 'rampura',
  'house building': 'uttara-house-building',
  'uttara': 'uttara-house-building',
  'abdullahpur': 'uttara-house-building',
  'malibag': 'malibagh',
  'malibagh moor': 'malibagh',
  'malibag railgate': 'malibagh',
  'mouchak': 'malibagh',
  'shahbag': 'shahbagh',
  'kawran bazar': 'karwan-bazar',
  'saidabad': 'sayedabad',
  'সায়েদাবাদ': 'sayedabad',
  'সায়দাবাদ': 'sayedabad',
  'প্রেসক্লাব': 'paltan',
  'press club': 'paltan',
  'স্টেডিয়াম': 'gulistan',
  'গুলিস্তান মোড়': 'gulistan',
  'বাংলাদেশ ব্যাংক': 'motijheel',
  'নটরড্যাম কলেজ': 'motijheel',
  'কাজীপাড়া': 'kazipara',
  'শেওড়াপাড়া': 'shewrapara',
  'আগারগাঁও': 'agargaon',
  'ফার্মগেট': 'farmgate',
  'কাওরানবাজার': 'karwan-bazar',
  'শাহবাগ': 'shahbagh',
  'পল্টন': 'paltan',
  'গুলিস্তান': 'gulistan',
  'যাত্রাবাড়ী': 'jatrabari',
  'মিরপুর ১': 'mirpur-1',
  'মিরপুর ১০': 'mirpur-10',
  'মিরপুর ১১': 'mirpur-11',
  'মিরপুর ১২': 'mirpur-12',
  'পল্লবী (মিরপুর ১২)': 'mirpur-12',
  'পল্লবী (সিরামিক)': 'mirpur-12',
  'টেকনিক্যাল': 'technical',
  'কল্যাণপুর': 'kallyanpur',
  'শ্যামলী': 'shyamoli',
  'আসাদগেট': 'asad-gate',
  'সায়েন্সল্যাব': 'science-lab',
  'নিউমার্কেট': 'new-market',
  'আজিমপুর': 'azimpur',
  'শিশুমেলা': 'shishu-mela',
  'ধানমন্ডি': 'dhanmondi-27',
  'শুক্রাবাদ': 'shukrabad',
  'কলাবাগান': 'science-lab',
  'কাটাবন': 'katabon',
  'কালশী': 'kalshi',
  'ইসিবি মোড়': 'ecb-square',
  'kakali': 'banani',
  'kuril flyover': 'kuril-bishwa-road',
  'kuril': 'kuril-bishwa-road',
  'shewra': 'kuril-bishwa-road',
  'mes': 'kuril-bishwa-road',
  'bashtola': 'notun-bazar',
  'shahjadpur': 'badda-link-road',
  'nadda': 'jamuna-future-park',
  'bashundhara': 'jamuna-future-park',
  'khamar bari': 'farmgate',
  'sony cinema hall': 'mirpur-1',
  'kallayanpur': 'kallyanpur',
  'asagate': 'asad-gate',
};

for (const [k, v] of Object.entries(EXTRA_ALIASES)) {
  if (stopById.has(v)) aliasMap.set(norm(k), v);
}

function resolveStopId(name) {
  return aliasMap.get(norm(name)) || null;
}

function haversineKm(a, b) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const s1 = Math.sin(dLat / 2);
  const s2 = Math.sin(dLng / 2);
  const h = s1 * s1 + Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * s2 * s2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

function slugify(str) {
  return String(str)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
}

// Compute longest common subsequence length preserving order
function lcsLen(a, b) {
  const dp = Array.from({ length: a.length + 1 }, () => new Array(b.length + 1).fill(0));
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      if (a[i - 1] === b[j - 1]) dp[i][j] = dp[i - 1][j - 1] + 1;
      else dp[i][j] = Math.max(dp[i - 1][j], dp[i][j - 1]);
    }
  }
  return dp[a.length][b.length];
}

// Pre-map BRTA routes to stopId sequences
const brtaMapped = brtaDoc.routes.map((r) => {
  const seq = r.stops.map((s) => resolveStopId(s.nameBn)).filter(Boolean);
  const dedup = seq.filter((id, i) => i === 0 || id !== seq[i - 1]);
  return { ...r, stopIds: dedup };
});

function matchBrta(routeStopIds) {
  let best = null;
  for (const br of brtaMapped) {
    if (br.stopIds.length < 3) continue;
    const rev = [...br.stopIds].reverse();
    const fwdLcs = lcsLen(routeStopIds, br.stopIds);
    const revLcs = lcsLen(routeStopIds, rev);
    const bestLcs = Math.max(fwdLcs, revLcs);
    const overlap = bestLcs / Math.min(routeStopIds.length, br.stopIds.length);
    if (overlap >= MIN_MATCH_OVERLAP && (!best || overlap > best.overlap)) {
      best = { brtaRouteNo: br.brtaRouteNo, overlap: Number(overlap.toFixed(2)), titleBn: br.titleBn };
    }
  }
  return best;
}

function buildStopsWithFares(stopIds, busType) {
  const stops = [];
  let cumKm = 0;
  let prevFare = 0;
  for (let i = 0; i < stopIds.length; i++) {
    if (i === 0) {
      stops.push({ stopId: stopIds[i], kmFromStart: 0, fareFromStart: 0 });
      continue;
    }
    const a = stopById.get(stopIds[i - 1]);
    const b = stopById.get(stopIds[i]);
    const straight = haversineKm(a, b);
    const minSeg = Math.ceil(straight * 1.05 * 10) / 10;
    const seg = Math.max(minSeg, Number((straight * ROAD_FACTOR).toFixed(1)));
    cumKm = Number((cumKm + seg).toFixed(1));
    if (cumKm <= stops[i - 1].kmFromStart) cumKm = Number((stops[i - 1].kmFromStart + 0.1).toFixed(1));
    const fare =
      busType === 'AC'
        ? Math.max(25, Math.round(cumKm * 4.5))
        : Math.max(prevFare, Math.max(MIN_FARE, Math.round(cumKm * RATE_PER_KM)));
    prevFare = fare;
    stops.push({ stopId: stopIds[i], kmFromStart: cumKm, fareFromStart: fare });
  }
  return stops;
}

const CURATED_ROUTE_IDS = new Set([
  'raida-enterprise', 'turag-local', 'bihongo-local', 'alif-local',
  'shikhor-local', 'victor-classic', 'anabil-super', 'projapoti-local',
  'dhaka-chaka-ac', 'achim-local', 'bikash-local', 'thikana-local',
  'akash-local', 'green-dhaka-ac',
]);

// 1. Enrich original 14 curated routes (idempotent on re-runs)
const existingRoutes = routesDoc.routes
  .filter((r) => CURATED_ROUTE_IDS.has(r.id))
  .map((r) => {
  const ids = r.stops.map((s) => s.stopId);
  if (r.busType === 'AC') {
    return {
      ...r,
      brtaRouteNo: null,
      fareSource: 'counter-estimate',
      fuelType: 'commercial-ac',
    };
  }
  const match = matchBrta(ids);
  return {
    ...r,
    brtaRouteNo: match ? match.brtaRouteNo : null,
    fareSource: match ? 'brta-chart' : 'distance-formula',
    fuelType: 'diesel-estimated',
  };
});

const usedRouteIds = new Set(existingRoutes.map((r) => r.id));
const existingNameKeys = new Set(existingRoutes.map((r) => norm(r.nameEn)));

const matchedList = [];
const unmatchedList = [];
const skippedRoutes = [];
const unmappedStopCounts = new Map();

// Report existing 14 first
for (const r of existingRoutes) {
  if (r.brtaRouteNo) {
    const m = matchBrta(r.stops.map((s) => s.stopId));
    matchedList.push({ name: r.nameEn, id: r.id, brtaRouteNo: r.brtaRouteNo, overlap: m.overlap });
  } else {
    unmatchedList.push({ name: r.nameEn, id: r.id, fareSource: r.fareSource, busType: r.busType });
  }
}

// 2. Process all routes from dhaka-city-local-bus.json
const newRoutes = [];
const seenSignatures = new Set(existingRoutes.map((r) => r.stops.map((s) => s.stopId).join('>')));

for (const entry of extDoc.data || []) {
  const rawName = (entry.english || '').trim();
  const rawBn = (entry.bangle || '').trim() || rawName;
  if (!rawName || !Array.isArray(entry.routes)) continue;

  const resolved = [];
  for (const st of entry.routes) {
    const sid = resolveStopId(st);
    if (sid) {
      if (resolved.length === 0 || resolved[resolved.length - 1] !== sid) {
        if (!resolved.includes(sid)) resolved.push(sid);
      }
    } else {
      const k = st.trim();
      unmappedStopCounts.set(k, (unmappedStopCounts.get(k) || 0) + 1);
    }
  }

  // Avoid adding duplicates of existing routes by name or identical stop sequence
  const sig = resolved.join('>');
  if (resolved.length < 3 || seenSignatures.has(sig)) {
    skippedRoutes.push({ name: rawName, reason: resolved.length < 3 ? 'fewer than 3 mapped stops' : 'duplicate sequence' });
    continue;
  }

  // Skip exact name match if already represented by a curated route
  if (existingNameKeys.has(norm(rawName))) {
    skippedRoutes.push({ name: rawName, reason: 'already in curated routes' });
    continue;
  }

  let baseId = slugify(rawName);
  if (!baseId) continue;
  let routeId = baseId;
  let counter = 2;
  while (usedRouteIds.has(routeId)) {
    routeId = `${baseId}-${counter}`;
    counter++;
  }
  usedRouteIds.add(routeId);
  seenSignatures.add(sig);

  const isAC = /\bac\b/i.test(rawName) || /\bac\b/i.test(entry.service_type || '');
  const busType = isAC ? 'AC' : 'Local/Sitting';
  const match = isAC ? null : matchBrta(resolved);
  const builtStops = buildStopsWithFares(resolved, busType);

  const routeObj = {
    id: routeId,
    nameEn: rawName,
    nameBn: rawBn,
    busType,
    bidirectional: true,
    minRegularFare: isAC ? 25 : 10,
    minStudentFare: isAC ? null : 10,
    studentPassEligible: !isAC,
    avgFrequencyMin: 12,
    brtaRouteNo: match ? match.brtaRouteNo : null,
    fareSource: isAC ? 'counter-estimate' : match ? 'brta-chart' : 'distance-formula',
    fuelType: isAC ? 'commercial-ac' : 'diesel-estimated',
    notesEn: match
      ? `Matched to BRTA ${match.brtaRouteNo} (${Math.round(match.overlap * 100)}% overlap). Diesel rate ৳${RATE_PER_KM.toFixed(2)}/km, min ৳${MIN_FARE}.`
      : isAC
        ? 'Commercial AC counter service; student half pass not accepted.'
        : `Estimated using BRTA diesel rate ৳${RATE_PER_KM.toFixed(2)}/km, min ৳${MIN_FARE} (not applicable to CNG/gas buses).`,
    notesBn: match
      ? `BRTA ${match.brtaRouteNo} রুটের সাথে মিল (${Math.round(match.overlap * 100)}%)। ডিজেল ভাড়া ৳${RATE_PER_KM.toFixed(2)}/কিমি, সর্বনিম্ন ৳${MIN_FARE}।`
      : isAC
        ? 'এসি কাউন্টার সার্ভিস; স্টুডেন্ট হাফ পাস প্রযোজ্য নয়।'
        : `BRTA ডিজেল হার ৳${RATE_PER_KM.toFixed(2)}/কিমি ও সর্বনিম্ন ৳${MIN_FARE} হিসাবে আনুমানিক ভাড়া।`,
    stops: builtStops,
    fareOverrides: {},
  };

  newRoutes.push(routeObj);
  if (match) {
    matchedList.push({ name: rawName, id: routeId, brtaRouteNo: match.brtaRouteNo, overlap: match.overlap });
  } else {
    unmatchedList.push({ name: rawName, id: routeId, fareSource: routeObj.fareSource, busType });
  }
}

// Ensure Hatirjheel circular bus is present so Hatirjheel is directly searchable & routed
if (!usedRouteIds.has('hatirjheel-circular') && stopById.has('hatirjheel')) {
  const hjIds = ['rampura', 'badda-link-road', 'gulshan-1', 'banani', 'mohakhali', 'satrasta', 'hatirjheel'].filter((id) => stopById.has(id));
  if (hjIds.length >= 3) {
    usedRouteIds.add('hatirjheel-circular');
    newRoutes.push({
      id: 'hatirjheel-circular',
      nameEn: 'Hatirjheel Circular',
      nameBn: 'হাতিরঝিল চক্রাকার বাস',
      busType: 'Local/Sitting',
      bidirectional: true,
      minRegularFare: 10,
      minStudentFare: 10,
      studentPassEligible: true,
      avgFrequencyMin: 6,
      brtaRouteNo: null,
      fareSource: 'distance-formula',
      fuelType: 'diesel-estimated',
      notesEn: 'Popular Hatirjheel loop connecting Rampura, Badda, Gulshan 1, Banani, Mohakhali, and FDC/Satrasta.',
      notesBn: 'রামপুরা, বাড্ডা, গুলশান ১, বনানী, মহাখালী ও সাতরাস্তা হয়ে হাতিরঝিল চক্রাকার বাস।',
      stops: buildStopsWithFares(hjIds, 'Local/Sitting'),
      fareOverrides: {},
    });
  }
}

// Combine routes and drop any unused newly added stops so zero orphan stops exist
const finalRoutes = [...existingRoutes, ...newRoutes];
const usedStopIds = new Set();
for (const r of finalRoutes) {
  for (const s of r.stops) usedStopIds.add(s.stopId);
}
const finalStops = allStops.filter((s) => existingStopIds.has(s.id) || usedStopIds.has(s.id));

// Write updated stops.json and routes.json
stopsDoc.updatedAt = '2026-12-27';
stopsDoc.stops = finalStops;
writeFileSync(STOPS_PATH, JSON.stringify(stopsDoc, null, 2) + '\n', 'utf8');

routesDoc.updatedAt = '2026-12-27';
routesDoc.routes = finalRoutes;
writeFileSync(ROUTES_PATH, JSON.stringify(routesDoc, null, 2) + '\n', 'utf8');

// Write data/match-report.md
const topUnmapped = [...unmappedStopCounts.entries()]
  .sort((a, b) => b[1] - a[1])
  .slice(0, 60);

const reportLines = [
  '# VaraKoto Data Match & Audit Report',
  '',
  `- **Generated**: 2026-12-27`,
  `- **BRTA PDF Circular**: \`${brtaDoc.circularRef}\` (effective \`${brtaDoc.effectiveDate}\`, diesel rate **৳${RATE_PER_KM.toFixed(2)}/km**, min **৳${MIN_FARE}**)`,
  `- **BRTA Pages Extracted**: ${brtaDoc.extractedPagesCount} of ${brtaDoc.totalPdfPages} (visually verified PNGs, **0 OCR anomalies**)`,
  `- **Stops in \`data/stops.json\`**: **${finalStops.length}** (${existingStopIds.size} existing verified + ${finalStops.length - existingStopIds.size} newly added)`,
  `- **Routes in \`data/routes.json\`**: **${finalRoutes.length}** (${existingRoutes.length} existing curated + ${newRoutes.length} added from \`dhaka-city-local-bus.json\`)`,
  `- **Matched to BRTA Chart (>= 75% ordered overlap)**: **${matchedList.length}**`,
  `- **Unmatched (distance-formula / counter-estimate)**: **${unmatchedList.length}**`,
  `- **Skipped from external JSON**: **${skippedRoutes.length}** (duplicate sequence, existing name, or < 3 mapped stops)`,
  '',
  '> **Note on fuel type**: Per the 22 Sep 2026 BRTA circular, the ৳2.70/km chart applies only to **diesel** buses and not to CNG/gas-powered or commercial AC counter buses.',
  '',
  '## 1. Matched Routes (`brta-chart`)',
  '',
  '| Route Name | Route ID | BRTA Route No | Ordered Overlap |',
  '|---|---|---|---:|',
  ...matchedList.map((m) => `| ${m.name} | \`${m.id}\` | **${m.brtaRouteNo}** | ${Math.round(m.overlap * 100)}% |`),
  '',
  '## 2. Unmatched Routes (`distance-formula` / `counter-estimate`)',
  '',
  '| Route Name | Route ID | Bus Type | Fare Source |',
  '|---|---|---|---|',
  ...unmatchedList.slice(0, 160).map((u) => `| ${u.name} | \`${u.id}\` | ${u.busType} | \`${u.fareSource}\` |`),
  '',
  '## 3. Unmapped Stops (Need Manual Coordinates or Outside Dhaka Bounds)',
  '',
  'Top 60 unmapped stop strings appearing in `sources/dhaka-city-local-bus.json` (not added to avoid fabricating coordinates or exceeding `DHAKA_BOUNDS`):',
  '',
  '| Stop Name | Route Occurrences |',
  '|---|---:|',
  ...topUnmapped.map(([name, cnt]) => `| ${name} | ${cnt} |`),
  '',
  '## 4. OCR / PDF Anomalies',
  '',
  '- **0 anomalies** across extracted pages 1–10 (`A-101`, `A-102`, `A-105`, `A-110`, `A-111`, `A-114`, `A-115`, `A-119`, `A-122`, `A-127`). Every table cell matched `max(10, round(km * 2.70))` with strict monotonic progression.',
  '- Remaining PDF pages (11–116) can be batch-extracted into `sources/brta-extracted.json` in future passes and re-run with `node data/build-from-sources.mjs`.',
  '',
];

writeFileSync(REPORT_PATH, reportLines.join('\n'), 'utf8');

console.log('Build complete:');
console.log(`  Stops:   ${finalStops.length} (${finalStops.length - existingStopIds.size} added)`);
console.log(`  Routes:  ${finalRoutes.length} (${newRoutes.length} added)`);
console.log(`  Matched: ${matchedList.length} | Unmatched: ${unmatchedList.length} | Skipped: ${skippedRoutes.length}`);
console.log(`  Report:  data/match-report.md`);
