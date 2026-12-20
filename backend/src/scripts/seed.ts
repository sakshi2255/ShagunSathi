import fs from 'node:fs/promises';
import bcrypt from 'bcryptjs';
import { getAdapters, resetAdapters } from '../adapters/index.js';
import { getConfig } from '../config/env.js';
import * as celebrationService from '../services/celebration.service.js';
import * as deliveryService from '../services/delivery.service.js';
import * as guestService from '../services/guest.service.js';
import * as marketplaceService from '../services/marketplace.service.js';
import * as notificationService from '../services/notification.service.js';
import * as wishlistService from '../services/wishlist.service.js';
import type { UserRecord, UserRole } from '../types/models.js';
import { newId, nowIso } from '../utils/id.js';

async function ensureUser(params: {
  name: string;
  email: string;
  password: string;
  roles: UserRole[];
  city: string;
  bio: string;
}) {
  const { db } = getAdapters();
  const normalized = params.email.toLowerCase();
  const existing = await db.query<UserRecord>({
    indexName: 'GSI1',
    pk: `USER_EMAIL#${normalized}`,
    limit: 1,
  });
  if (existing[0]) return existing[0];

  const now = nowIso();
  const id = newId('usr');
  const record: UserRecord = {
    PK: `USER#${id}`,
    SK: 'PROFILE',
    GSI1PK: `USER_EMAIL#${normalized}`,
    GSI1SK: 'PROFILE',
    entityType: 'User',
    id,
    name: params.name,
    email: normalized,
    passwordHash: await bcrypt.hash(params.password, 10),
    roles: params.roles,
    city: params.city,
    bio: params.bio,
    isDemo: true,
    createdAt: now,
    updatedAt: now,
  };
  await db.put(record);
  return record;
}

function futureDate(daysAhead: number): string {
  const d = new Date(Date.now() + daysAhead * 24 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}

async function seed() {
  const cfg = getConfig();
  if (cfg.databaseProvider === 'local') {
    const forceReset = process.argv.includes('--reset');
    if (forceReset) {
      await fs.rm(cfg.localDbPath, { force: true });
      resetAdapters();
    }
  }

  const { db } = getAdapters();
  const existingEvents = await db.scanByEntity('Celebration');
  if (existingEvents.length > 0 && !process.argv.includes('--reset')) {
    console.log('Database already contains data. Run with --reset to reseed fresh demo data.');
    return;
  }

  console.log('Seeding ShagunSaathi demo dataset...');

  const demoPass = 'Shagun@2026';

  const host = await ensureUser({
    name: 'Ananya Sharma',
    email: 'host@shagunsaathi.demo',
    password: demoPass,
    roles: ['host', 'guest', 'seller'],
    city: 'Pune',
    bio: 'Planning celebrations with zero waste and heartfelt gifts.',
  });
  const guest = await ensureUser({
    name: 'Rohan Kulkarni',
    email: 'guest@shagunsaathi.demo',
    password: demoPass,
    roles: ['guest', 'host'],
    city: 'Mumbai',
    bio: 'Always happy to pick thoughtful pre-owned gifts!',
  });
  const seller = await ensureUser({
    name: 'Meera Patel',
    email: 'seller@shagunsaathi.demo',
    password: demoPass,
    roles: ['seller', 'guest'],
    city: 'Mumbai',
    bio: 'Relisting brassware, lamps & decor from family functions.',
  });
  const traveller = await ensureUser({
    name: 'Kabir Verma',
    email: 'traveller@shagunsaathi.demo',
    password: demoPass,
    roles: ['traveller', 'guest'],
    city: 'Pune',
    bio: 'Frequent Mumbai ↔ Pune weekend traveller.',
  });
  const admin = await ensureUser({
    name: 'Saathi Admin',
    email: 'admin@shagunsaathi.demo',
    password: demoPass,
    roles: ['admin', 'host', 'guest', 'seller', 'traveller'],
    city: 'Bengaluru',
    bio: 'Platform steward keeping ShagunSaathi friendly and safe.',
  });

  const asAuth = (u: UserRecord) => ({ userId: u.id, email: u.email, name: u.name, roles: u.roles });

  // Celebrations across diverse categories & visibility modes
  const housewarming = await celebrationService.createCelebration(asAuth(host), {
    title: 'Sharma Housewarming — Griha Pravesh',
    description:
      'We are moving into our sunny Kothrud apartment! Help us build a cozy, clutter-free home with gifts that last or pre-loved treasures.',
    category: 'housewarming',
    eventDate: futureDate(18),
    eventTime: '11:00',
    venue: 'Gulmohar Greens, Kothrud',
    city: 'Pune',
    coverImageUrl: '/images/celebration-housewarming.jpg',
    visibility: 'public',
    contributionAccess: 'open',
    slug: 'sharma-griha-pravesh',
    isDemo: true,
  });

  const diwali = await celebrationService.createCelebration(asAuth(host), {
    title: 'Eco Diwali Milan 2026',
    description:
      'Let us light up the evening with reusable brass diyas, handmade lanterns, and zero single-use plastic decor.',
    category: 'diwali',
    eventDate: futureDate(32),
    eventTime: '18:30',
    venue: 'Lotus Courtyard Clubhouse',
    city: 'Mumbai',
    coverImageUrl: '/images/celebration-diwali.jpg',
    visibility: 'public',
    contributionAccess: 'open',
    slug: 'eco-diwali-milan-2026',
    isDemo: true,
  });

  const birthday = await celebrationService.createCelebration(asAuth(guest), {
    title: "Aarav's 1st Birthday Picnic",
    description:
      'A joyful garden brunch celebrating one wonderful year! Wooden toys, picture books, and a contribution toward his balance bike.',
    category: 'birthday',
    eventDate: futureDate(10),
    eventTime: '10:30',
    venue: 'Empress Garden Pavilion',
    city: 'Pune',
    coverImageUrl: '/images/celebration-birthday.jpg',
    visibility: 'public',
    contributionAccess: 'open',
    slug: 'aarav-first-birthday',
    isDemo: true,
  });

  const wedding = await celebrationService.createCelebration(asAuth(host), {
    title: 'Neha & Vikram Wedding Utsav',
    description:
      'Join us for sangeet, pheras, and heartfelt blessings. No duplicate mixer-grinders please — pick from our curated wishlist or honeymoon goal!',
    category: 'wedding',
    eventDate: futureDate(45),
    eventTime: '17:00',
    venue: 'Rajasthani Haveli Lawns',
    city: 'Jaipur',
    coverImageUrl: '/images/celebration-wedding.jpg',
    visibility: 'private',
    contributionAccess: 'invited_only',
    welcomeMessage: 'Warm welcome from the Sharma & Kapoor families! Please verify your invitation to view our private wedding wishlist.',
    slug: 'neha-vikram-wedding',
    isDemo: true,
  });

  // Unlisted celebration (share link only)
  const christmas = await celebrationService.createCelebration(asAuth(host), {
    title: 'Cozy Christmas Eve Exchange',
    description: 'Link-only family gathering with pre-loved gifts, books, and homemade cookies.',
    category: 'christmas',
    eventDate: futureDate(4),
    eventTime: '19:00',
    venue: 'Terrace Studio, Baner',
    city: 'Pune',
    coverImageUrl: '/images/celebration-christmas.jpg',
    visibility: 'unlisted',
    contributionAccess: 'invited_only',
    slug: 'cozy-christmas-eve',
    isDemo: true,
  });

  // Seed private guest list & a pending access request on the Private Wedding
  await guestService.addGuest(asAuth(host), wedding.id, {
    fullName: 'Rohan Kulkarni',
    email: 'guest@shagunsaathi.demo',
    phone: '9876543210',
    category: 'friends',
    status: 'invited',
    canContribute: true,
    notes: 'College best friend',
    isDemo: true,
  });
  await guestService.addGuest(asAuth(host), wedding.id, {
    fullName: 'Meera Patel',
    email: 'seller@shagunsaathi.demo',
    phone: '9876543211',
    category: 'brides_family',
    status: 'approved',
    canContribute: true,
    notes: "Bride's aunt",
    isDemo: true,
  });
  await guestService.addGuest(asAuth(host), wedding.id, {
    fullName: 'Kabir Verma',
    email: 'traveller@shagunsaathi.demo',
    phone: '9876543212',
    category: 'grooms_family',
    status: 'invited',
    canContribute: true,
    notes: "Groom's cousin",
    isDemo: true,
  });
  await guestService.createAccessRequest(wedding.id, {
    fullName: 'Priya Nair',
    relationship: "Bride's college roommate",
    email: 'priya.nair@example.demo',
    phone: '9876599999',
    message: 'So excited for you both! Could you please approve my invitation?',
  });

  // Seed wishlist item on unlisted Christmas event
  await wishlistService.addWishlistItem(asAuth(host), christmas.id, {
    name: 'Eco-wrapped Storybooks Bundle',
    description: 'Pre-loved fiction or holiday picture books for the gift exchange.',
    category: 'Books & Games',
    priority: 'medium',
    quantity: 2,
    fulfilmentMode: 'pre_owned',
    isDemo: true,
  });

  // Marketplace Listings (new & pre-owned with real local product photographs)
  const brassDiyaListing = await marketplaceService.createListing(asAuth(seller), {
    title: 'Vintage Brass Urli & Diya Set (7 pcs)',
    description:
      'Used once at our anniversary puja, gently polished and gleaming. Comes in a reusable velvet storage box.',
    category: 'Home & Decor',
    price: 1850,
    originalPrice: 3600,
    condition: 'like_new',
    location: 'Mumbai',
    imageUrl: '/images/product-brass-urli.jpg',
    tags: ['brass', 'urli', 'diya', 'diwali', 'puja', 'housewarming'],
    sourceEventId: wedding.id,
    isDemo: true,
  });

  await marketplaceService.createListing(asAuth(seller), {
    title: 'Copper Hammered Serving Bowl Set',
    description:
      'Handcrafted copper serving bowls (set of 4) with steel lining. Great for festive dinners and housewarming hampers.',
    category: 'Kitchen & Dining',
    price: 2200,
    originalPrice: 4100,
    condition: 'gently_used',
    location: 'Pune',
    imageUrl: '/images/product-copper-bowls.jpg',
    tags: ['copper', 'kitchen', 'serving', 'dining', 'bowls'],
    isDemo: true,
  });

  const fairyLightsListing = await marketplaceService.createListing(asAuth(host), {
    title: 'Warm Fairy Curtain Lights (3x3m, 2 strings)',
    description:
      'Tested and untangled warm-white LED curtain lights used for one balcony celebration. Zero burnt bulbs.',
    category: 'Lighting & Decor',
    price: 650,
    originalPrice: 1200,
    condition: 'like_new',
    location: 'Mumbai',
    imageUrl: '/images/product-fairy-lights.jpg',
    tags: ['lights', 'fairy', 'lantern', 'diwali', 'decor'],
    isDemo: true,
  });

  await marketplaceService.createListing(asAuth(traveller), {
    title: 'Solid Teak Wooden Toy Blocks (40 pcs)',
    description:
      'Natural beeswax finish Montessori wooden building blocks. Smooth edges, zero plastic, clean cotton pouch included.',
    category: 'Kids & Toys',
    price: 950,
    originalPrice: 1999,
    condition: 'gently_used',
    location: 'Pune',
    imageUrl: '/images/product-wooden-blocks.jpg',
    tags: ['wooden', 'toys', 'blocks', 'birthday', 'kids'],
    isDemo: true,
  });

  await marketplaceService.createListing(asAuth(seller), {
    title: 'Filter Coffee Brass Davara Tumbler (Set of 6)',
    description:
      'Brand new unused South Indian brass davara tumbler set received as a duplicate wedding gift.',
    category: 'Kitchen & Dining',
    price: 1500,
    originalPrice: 2400,
    condition: 'brand_new',
    location: 'Bengaluru',
    imageUrl: '/images/product-filter-coffee.jpg',
    tags: ['coffee', 'brass', 'kitchen', 'tumbler'],
    isDemo: true,
  });

  await marketplaceService.createListing(asAuth(guest), {
    title: 'Marigold Fabric Toran & Backdrop Drapes',
    description:
      'Washable reusable festive marigold garlands (12 strands) plus mustard & pink dupatta drapes for haldi or Diwali.',
    category: 'Festive Decor',
    price: 1100,
    originalPrice: 2300,
    condition: 'gently_used',
    location: 'Jaipur',
    imageUrl: '/images/product-marigold-toran.jpg',
    tags: ['toran', 'marigold', 'diwali', 'wedding', 'decor'],
    isDemo: true,
  });

  // Wishlist items for Sharma Housewarming
  const hwUrli = await wishlistService.addWishlistItem(asAuth(host), housewarming.id, {
    name: 'Brass Urli & Diya Set for foyer',
    description: 'Prefer gently used or vintage brassware to add warmth to our entrance.',
    category: 'Home & Decor',
    priority: 'high',
    quantity: 1,
    targetAmount: 2500,
    fulfilmentMode: 'pre_owned',
    linkedListingId: brassDiyaListing.id,
    isDemo: true,
  });

  await wishlistService.addWishlistItem(asAuth(host), housewarming.id, {
    name: 'Copper Serving Bowls',
    description: 'For hosting family lunches — new or pre-loved in good shape.',
    category: 'Kitchen & Dining',
    priority: 'medium',
    quantity: 1,
    targetAmount: 2800,
    fulfilmentMode: 'either',
    isDemo: true,
  });

  const hwEspressoGoal = await wishlistService.addWishlistItem(asAuth(host), housewarming.id, {
    name: 'South Indian Espresso & Coffee Corner Fund',
    description: 'Chip in together toward our dream countertop coffee maker!',
    category: 'Appliances',
    priority: 'essential',
    quantity: 1,
    targetAmount: 15000,
    fulfilmentMode: 'contribution',
    isDemo: true,
  });

  // Diwali wishlist
  await wishlistService.addWishlistItem(asAuth(host), diwali.id, {
    name: 'Warm Fairy Curtain Lights',
    description: 'Reusable warm-white balcony lights for Diwali evening.',
    category: 'Lighting & Decor',
    priority: 'high',
    quantity: 2,
    targetAmount: 1000,
    fulfilmentMode: 'pre_owned',
    linkedListingId: fairyLightsListing.id,
    isDemo: true,
  });

  await wishlistService.addWishlistItem(asAuth(host), diwali.id, {
    name: 'Reusable Marigold Toran Garland',
    description: 'Fabric garlands we can reuse every festival.',
    category: 'Festive Decor',
    priority: 'medium',
    quantity: 1,
    targetAmount: 1500,
    fulfilmentMode: 'either',
    isDemo: true,
  });

  // Birthday wishlist
  await wishlistService.addWishlistItem(asAuth(guest), birthday.id, {
    name: 'Wooden Building Blocks',
    description: 'Plastic-free Montessori wooden blocks for Aarav.',
    category: 'Kids & Toys',
    priority: 'high',
    quantity: 1,
    targetAmount: 1400,
    fulfilmentMode: 'pre_owned',
    isDemo: true,
  });

  const bikeGoal = await wishlistService.addWishlistItem(asAuth(guest), birthday.id, {
    name: 'Balance Bike Group Gift',
    description: 'Help Aarav zoom around the park on his first wooden balance bike.',
    category: 'Kids & Toys',
    priority: 'essential',
    quantity: 1,
    targetAmount: 8000,
    fulfilmentMode: 'contribution',
    isDemo: true,
  });

  // Wedding wishlist
  await wishlistService.addWishlistItem(asAuth(host), wedding.id, {
    name: 'Coorg Honeymoon Homestay Fund',
    description: 'Instead of duplicate gifts, help us sip coffee in the misty hills!',
    category: 'Experiences',
    priority: 'essential',
    quantity: 1,
    targetAmount: 40000,
    fulfilmentMode: 'contribution',
    isDemo: true,
  });

  await wishlistService.addWishlistItem(asAuth(host), wedding.id, {
    name: 'Brass Coffee Tumbler Set',
    description: 'Traditional brass tumblers for morning filter kaapi.',
    category: 'Kitchen & Dining',
    priority: 'nice_to_have',
    quantity: 1,
    targetAmount: 2200,
    fulfilmentMode: 'new',
    isDemo: true,
  });

  // Seed a couple of simulated contributions
  await wishlistService.createContribution(asAuth(guest), housewarming.id, hwEspressoGoal.id, {
    amount: 3500,
    message: 'Warmest wishes for your new home! Save me a cup of filter coffee.',
    idempotencyKey: 'seed-contrib-1',
  });
  await wishlistService.createContribution(asAuth(seller), housewarming.id, hwEspressoGoal.id, {
    amount: 2500,
    message: 'Congratulations Ananya!',
    idempotencyKey: 'seed-contrib-2',
  });
  await wishlistService.createContribution(asAuth(host), birthday.id, bikeGoal.id, {
    amount: 2000,
    message: 'Happy 1st birthday little champ!',
    idempotencyKey: 'seed-contrib-3',
  });

  // Traveller Routes
  const mumbaiPune = await deliveryService.createTravellerRoute(asAuth(traveller), {
    origin: 'Mumbai',
    destination: 'Pune',
    stops: ['Lonavala'],
    travelDate: futureDate(3),
    availableCapacity: 'medium',
    maxWeightKg: 8,
    preferredCategories: ['Home & Decor', 'Lighting & Decor', 'Kids & Toys'],
    deliveryFee: 250,
    notes: 'Driving via Mumbai-Pune Expressway on Saturday morning.',
    isDemo: true,
  });

  await deliveryService.createTravellerRoute(asAuth(guest), {
    origin: 'Delhi',
    destination: 'Jaipur',
    stops: ['Gurugram'],
    travelDate: futureDate(5),
    availableCapacity: 'large',
    maxWeightKg: 15,
    preferredCategories: ['Festive Decor', 'Kitchen & Dining'],
    deliveryFee: 400,
    notes: 'Taking SUV for a family wedding in Jaipur.',
    isDemo: true,
  });

  await deliveryService.createTravellerRoute(asAuth(seller), {
    origin: 'Bengaluru',
    destination: 'Pune',
    stops: ['Hyderabad'],
    travelDate: futureDate(8),
    availableCapacity: 'small',
    maxWeightKg: 4,
    preferredCategories: ['Kitchen & Dining', 'Gifts & Decor'],
    deliveryFee: 300,
    notes: 'Overnight bus/flight with carry-on room for a small gift box.',
    isDemo: true,
  });

  // Sample Delivery Request matched to Mumbai → Pune
  await deliveryService.createDeliveryRequest(asAuth(host), {
    pickupLocation: 'Mumbai',
    destination: 'Pune',
    preferredDate: futureDate(3),
    itemDetails: 'Brass Urli & Diya Set (carefully bubble-wrapped box)',
    packageSize: 'medium',
    category: 'Home & Decor',
    deliveryFee: 280,
    routeId: mumbaiPune.id,
    listingId: brassDiyaListing.id,
    eventId: housewarming.id,
    itemId: hwUrli.id,
    isDemo: true,
  });

  await notificationService.createNotification({
    userId: admin.id,
    type: 'report_updated',
    title: 'Welcome to ShagunSaathi Demo!',
    message: 'Seed data loaded successfully. All financial & delivery actions are clearly marked simulated.',
    link: '/admin',
  });

  console.log('\nSeed complete! Demo accounts (password: Shagun@2026):');
  console.log('  Host:      host@shagunsaathi.demo');
  console.log('  Guest:     guest@shagunsaathi.demo');
  console.log('  Seller:    seller@shagunsaathi.demo');
  console.log('  Traveller: traveller@shagunsaathi.demo');
  console.log('  Admin:     admin@shagunsaathi.demo');
}

seed().catch((err) => {
  console.error('Seed failed:', err);
  process.exit(1);
});
