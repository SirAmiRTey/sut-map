import { z } from 'zod';

export const BLIP_ICON_KEYS = [
  'mission_letter',
  'admin_star',
  'wanted_star',
  'briefcase_work',
  'lab_tech',
  'auditorium',
  'print_copy',
  'wifi_hub',
  'safehouse',
  'shoe_store',
  'clothing_hanger',
  'shop_bag',
  'store_247',
  'barber_scissors',
  'wrench_garage',
  'repair_wrench',
  'car_spray',
  'bank_atm',
  'dollar_coin',
  'food_burger',
  'coffee',
  'biker_drink',
  'park_palm',
  'gym_barbell',
  'sports_field',
  'pool_swim',
  'golf_flag',
  'runner_track',
  'trophy_award',
  'target_range',
  'gun_shop',
  'music_vinyl',
  'camera_view',
  'medical_cross',
  'health_plus',
  'shield_security',
  'securoserv',
  'landmark_monument',
  'gate_checkpoint',
  'waypoint_cross',
  'parking_car',
  'sports_car',
  'garage_building',
  'bike_scooter',
  'bus_transit',
  'subway_metro',
  'taxi_cab',
  'info_point',
  'keycard_pass',
  'phone_booth',
] as const;

export type BlipIconKey = (typeof BLIP_ICON_KEYS)[number];
export const blipIconKeySchema = z.enum(BLIP_ICON_KEYS);

export const LEGACY_BLIP_FALLBACKS: Record<string, BlipIconKey> = {
  library: 'print_copy',
  mosque: 'mission_letter',
  restroom_wc: 'info_point',
};

export const LEONIDA_SWATCHES = [
  '#FFD166',
  '#FF4D97',
  '#00E5FF',
  '#B678FF',
  '#34E89E',
  '#FF9E44',
  '#4DA6FF',
  '#FF6B6B',
] as const;

export type BlipCategoryId =
  | 'mission_academic'
  | 'gta_lifestyle'
  | 'food_hangout'
  | 'sports_events'
  | 'safety_landmark'
  | 'transit_parking';

export interface BlipCategoryGroup {
  id: BlipCategoryId;
  labelFa: string;
}

export const BLIP_CATEGORIES: readonly BlipCategoryGroup[] = [
  { id: 'mission_academic', labelFa: 'ماموریت، اداری و فناوری' },
  { id: 'gta_lifestyle', labelFa: 'آیکون‌های کلاسیک GTA' },
  { id: 'food_hangout', labelFa: 'تغذیه، کافه و پارک' },
  { id: 'sports_events', labelFa: 'ورزش، رویداد و هنر' },
  { id: 'safety_landmark', labelFa: 'ایمنی، درمان و راهنما' },
  { id: 'transit_parking', labelFa: 'پارکینگ و تردد' },
] as const;

export interface BlipIconDef {
  key: BlipIconKey;
  labelFa: string;
  category: BlipCategoryId;
  defaultColor: (typeof LEONIDA_SWATCHES)[number];
  gtaSpriteName: string;
  usesCodeText?: boolean;
}

export const BLIP_ICONS: readonly BlipIconDef[] = [
  {
    key: 'mission_letter',
    labelFa: 'نشان کد ماموریت (GTA)',
    category: 'mission_academic',
    defaultColor: '#FFD166',
    gtaSpriteName: 'radar_armenian_family / mission_letter',
    usesCodeText: true,
  },
  {
    key: 'admin_star',
    labelFa: 'ستاره ویژه GTA',
    category: 'mission_academic',
    defaultColor: '#FF4D97',
    gtaSpriteName: 'radar_community_series',
  },
  {
    key: 'wanted_star',
    labelFa: 'ستاره تحت‌تعقیب (Wanted)',
    category: 'mission_academic',
    defaultColor: '#FFD166',
    gtaSpriteName: 'radar_crim_wanted',
  },
  {
    key: 'briefcase_work',
    labelFa: 'کیف اداری ماموریت',
    category: 'mission_academic',
    defaultColor: '#FFD166',
    gtaSpriteName: 'radar_capture_the_flag',
  },
  {
    key: 'lab_tech',
    labelFa: 'لپ‌تاپ آزمایشگاه و هک',
    category: 'mission_academic',
    defaultColor: '#00E5FF',
    gtaSpriteName: 'radar_laptop',
  },
  {
    key: 'auditorium',
    labelFa: 'سینما و آمفی‌تئاتر',
    category: 'mission_academic',
    defaultColor: '#B678FF',
    gtaSpriteName: 'radar_cinema',
  },
  {
    key: 'print_copy',
    labelFa: 'اسناد و انتشارات',
    category: 'mission_academic',
    defaultColor: '#B678FF',
    gtaSpriteName: 'radar_reg_papers',
  },
  {
    key: 'wifi_hub',
    labelFa: 'دکل سیگنال و اینترنت',
    category: 'mission_academic',
    defaultColor: '#00E5FF',
    gtaSpriteName: 'radar_signal_jammer',
  },
  {
    key: 'safehouse',
    labelFa: 'خانه امن (Safehouse)',
    category: 'gta_lifestyle',
    defaultColor: '#34E89E',
    gtaSpriteName: 'radar_safehouse',
  },
  {
    key: 'shoe_store',
    labelFa: 'کفش پاشنه‌بلند (Vice Club)',
    category: 'gta_lifestyle',
    defaultColor: '#FF4D97',
    gtaSpriteName: 'radar_strip_club',
  },
  {
    key: 'clothing_hanger',
    labelFa: 'پوشاک و لباس (Binco)',
    category: 'gta_lifestyle',
    defaultColor: '#B678FF',
    gtaSpriteName: 'radar_clothes_store',
  },
  {
    key: 'shop_bag',
    labelFa: 'سبد خرید و فروشگاه',
    category: 'gta_lifestyle',
    defaultColor: '#FF4D97',
    gtaSpriteName: 'radar_heist',
  },
  {
    key: 'store_247',
    labelFa: 'ملک تجاری / تعاونی ($)',
    category: 'gta_lifestyle',
    defaultColor: '#FF9E44',
    gtaSpriteName: 'radar_business',
  },
  {
    key: 'barber_scissors',
    labelFa: 'قیچی آرایشگاه (Barber)',
    category: 'gta_lifestyle',
    defaultColor: '#FF4D97',
    gtaSpriteName: 'radar_barber',
  },
  {
    key: 'wrench_garage',
    labelFa: 'آچار دوگانه کارگاه (Benny’s)',
    category: 'gta_lifestyle',
    defaultColor: '#FF9E44',
    gtaSpriteName: 'radar_bennys',
  },
  {
    key: 'repair_wrench',
    labelFa: 'آچار تعمیرات',
    category: 'gta_lifestyle',
    defaultColor: '#FF9E44',
    gtaSpriteName: 'radar_repair',
  },
  {
    key: 'car_spray',
    labelFa: 'اسپری رنگ (LS Customs)',
    category: 'gta_lifestyle',
    defaultColor: '#00E5FF',
    gtaSpriteName: 'radar_car_mod_shop',
  },
  {
    key: 'bank_atm',
    labelFa: 'اسکناس بانک و مالی',
    category: 'gta_lifestyle',
    defaultColor: '#FFD166',
    gtaSpriteName: 'radar_production_money',
  },
  {
    key: 'dollar_coin',
    labelFa: 'سکه دلار ($)',
    category: 'gta_lifestyle',
    defaultColor: '#FFD166',
    gtaSpriteName: 'radar_temp_3',
  },
  {
    key: 'food_burger',
    labelFa: 'پیتزا و سلف‌سرویس',
    category: 'food_hangout',
    defaultColor: '#FF9E44',
    gtaSpriteName: 'radar_pizza_this',
  },
  {
    key: 'coffee',
    labelFa: 'نوشیدنی و کافه (Bar)',
    category: 'food_hangout',
    defaultColor: '#FF9E44',
    gtaSpriteName: 'radar_bar',
  },
  {
    key: 'biker_drink',
    labelFa: 'بطری بوفه و پاتوق',
    category: 'food_hangout',
    defaultColor: '#FF9E44',
    gtaSpriteName: 'radar_biker_bar',
  },
  {
    key: 'park_palm',
    labelFa: 'پارک و فضای سبز',
    category: 'food_hangout',
    defaultColor: '#34E89E',
    gtaSpriteName: 'radar_cayo_series',
  },
  {
    key: 'gym_barbell',
    labelFa: 'بازوی باشگاه و بدنسازی',
    category: 'sports_events',
    defaultColor: '#4DA6FF',
    gtaSpriteName: 'radar_arm_wrestling',
  },
  {
    key: 'sports_field',
    labelFa: 'راکت تنیس و زمین ورزش',
    category: 'sports_events',
    defaultColor: '#34E89E',
    gtaSpriteName: 'radar_tennis',
  },
  {
    key: 'pool_swim',
    labelFa: 'استخر و شنا',
    category: 'sports_events',
    defaultColor: '#34E89E',
    gtaSpriteName: 'radar_swimming_pool',
  },
  {
    key: 'golf_flag',
    labelFa: 'پرچم زمین چمن',
    category: 'sports_events',
    defaultColor: '#34E89E',
    gtaSpriteName: 'radar_golf',
  },
  {
    key: 'runner_track',
    labelFa: 'دونده پیست دوومیدانی',
    category: 'sports_events',
    defaultColor: '#34E89E',
    gtaSpriteName: 'radar_triathlon',
  },
  {
    key: 'trophy_award',
    labelFa: 'جام قهرمانی و مسابقات',
    category: 'sports_events',
    defaultColor: '#FFD166',
    gtaSpriteName: 'radar_trophy',
  },
  {
    key: 'target_range',
    labelFa: 'نشانه‌گیر هدف (Range)',
    category: 'sports_events',
    defaultColor: '#FF6B6B',
    gtaSpriteName: 'radar_shooting_range',
  },
  {
    key: 'gun_shop',
    labelFa: 'فروشگاه تجهیزات (Ammu)',
    category: 'sports_events',
    defaultColor: '#FF6B6B',
    gtaSpriteName: 'radar_gun_shop',
  },
  {
    key: 'music_vinyl',
    labelFa: 'نت موسیقی و کانون هنر',
    category: 'sports_events',
    defaultColor: '#FF4D97',
    gtaSpriteName: 'radar_music_venue',
  },
  {
    key: 'camera_view',
    labelFa: 'دوربین عکاسی و دیدنی',
    category: 'sports_events',
    defaultColor: '#00E5FF',
    gtaSpriteName: 'radar_camera',
  },
  {
    key: 'medical_cross',
    labelFa: 'ستاره اورژانس و درمانگاه',
    category: 'safety_landmark',
    defaultColor: '#FF6B6B',
    gtaSpriteName: 'radar_hospital',
  },
  {
    key: 'health_plus',
    labelFa: 'صلیب سلامت (+)',
    category: 'safety_landmark',
    defaultColor: '#34E89E',
    gtaSpriteName: 'radar_weapon_health',
  },
  {
    key: 'shield_security',
    labelFa: 'سپر انتظامات و حراست',
    category: 'safety_landmark',
    defaultColor: '#4DA6FF',
    gtaSpriteName: 'radar_police_station',
  },
  {
    key: 'securoserv',
    labelFa: 'نشان حفاظتی SecuroServ',
    category: 'safety_landmark',
    defaultColor: '#00E5FF',
    gtaSpriteName: 'radar_securoserv',
  },
  {
    key: 'landmark_monument',
    labelFa: 'ساختمان شاخص و برج',
    category: 'safety_landmark',
    defaultColor: '#B678FF',
    gtaSpriteName: 'radar_agency',
  },
  {
    key: 'info_point',
    labelFa: 'نشان اطلاعات و راهنما (i)',
    category: 'safety_landmark',
    defaultColor: '#00E5FF',
    gtaSpriteName: 'radar_info_icon',
  },
  {
    key: 'keycard_pass',
    labelFa: 'کارت دسترسی / کلید',
    category: 'safety_landmark',
    defaultColor: '#FFD166',
    gtaSpriteName: 'radar_keycard',
  },
  {
    key: 'phone_booth',
    labelFa: 'گوشی / ارتباطات',
    category: 'safety_landmark',
    defaultColor: '#00E5FF',
    gtaSpriteName: 'radar_mobile_phone',
  },
  {
    key: 'gate_checkpoint',
    labelFa: 'پرچم شطرنجی ورودی/مسابقه',
    category: 'transit_parking',
    defaultColor: '#FFD166',
    gtaSpriteName: 'radar_raceflag',
  },
  {
    key: 'waypoint_cross',
    labelFa: 'نقطه هدف GPS (Waypoint)',
    category: 'transit_parking',
    defaultColor: '#00E5FF',
    gtaSpriteName: 'radar_waypoint',
  },
  {
    key: 'parking_car',
    labelFa: 'تابلو پارکینگ (P)',
    category: 'transit_parking',
    defaultColor: '#4DA6FF',
    gtaSpriteName: 'radar_property',
  },
  {
    key: 'sports_car',
    labelFa: 'خودرو سواری',
    category: 'transit_parking',
    defaultColor: '#4DA6FF',
    gtaSpriteName: 'radar_sports_car',
  },
  {
    key: 'garage_building',
    labelFa: 'پارکینگ طبقاتی / گاراژ',
    category: 'transit_parking',
    defaultColor: '#4DA6FF',
    gtaSpriteName: 'radar_multistorey_garage',
  },
  {
    key: 'bike_scooter',
    labelFa: 'دوچرخه و اسکوتر',
    category: 'transit_parking',
    defaultColor: '#34E89E',
    gtaSpriteName: 'radar_bicycle',
  },
  {
    key: 'bus_transit',
    labelFa: 'ایستگاه اتوبوس / BRT',
    category: 'transit_parking',
    defaultColor: '#00E5FF',
    gtaSpriteName: 'radar_bus',
  },
  {
    key: 'subway_metro',
    labelFa: 'ایستگاه مترو',
    category: 'transit_parking',
    defaultColor: '#00E5FF',
    gtaSpriteName: 'radar_train_subway',
  },
  {
    key: 'taxi_cab',
    labelFa: 'ایستگاه تاکسی',
    category: 'transit_parking',
    defaultColor: '#FFD166',
    gtaSpriteName: 'radar_taxi',
  },
] as const;

export const BLIP_ICON_MAP: Record<BlipIconKey, BlipIconDef> = Object.fromEntries(
  BLIP_ICONS.map((b) => [b.key, b]),
) as Record<BlipIconKey, BlipIconDef>;

export function resolveBlipKey(key: string): BlipIconKey {
  if (key in BLIP_ICON_MAP) return key as BlipIconKey;
  if (key in LEGACY_BLIP_FALLBACKS) return LEGACY_BLIP_FALLBACKS[key];
  return 'mission_letter';
}

export function getBlipIconDef(key: string): BlipIconDef {
  return BLIP_ICON_MAP[resolveBlipKey(key)];
}
