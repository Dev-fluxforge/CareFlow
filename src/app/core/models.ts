export interface HeadlineMetrics {
  total_regions: number;
  total_countries: number;
  uk_region_count: number;
  earliest_year: number;
  latest_year: number;
  wait_baseline_year: number;
  latest_period: string;
  forecast_period: string;
  history_start_period: string;
  history_end_period: string;
  uk_elective_wait_change_pct: number;
  uk_recovery_rank: number;
  uk_avg_alos_days: number;
  uk_best_alos_days: number;
  uk_best_region_id: string;
  uk_worst_region_id: string;
  uk_readmission_30d_pct: number;
  uk_vacancy_rate_pct: number;
  uk_clinical_vacancy_text: string;
  uk_patients_gained_pct_if_best: number;
  uk_patients_gained_count_if_best: number;
  uk_co2e_avoided_kt_if_best: number;
  uk_bed_days_saved_if_best: number;
  workforce_pair_count: number;
  workforce_years_range: string;
}

export interface DatePeriod {
  date_id: string;
  year: string;
  quarter: string;
  period_label: string;
  pandemic_phase: string;
}

export interface CountryRanking {
  country_code: string;
  country_name: string;
  eu_member: boolean;
  income_group: string;
  who_region: string;
  waits_2019: number;
  waits_2024: number;
  wait_change_pct: number;
  recovery_rank_worst_first: number;
}

export interface RegionSummary {
  region_id: string;
  region_name: string;
  country_code: string;
  country_name: string;
  eu_member: boolean;
  income_group: string;
  who_region: string;
  population: number;
  hospitals: number;
  total_beds: number;
  annual_admissions: number;
  alos_days: number;
  readmission_30d_pct: number;
  icu_occupancy_pct: number;
  ed_4hr_pct: number;
  elective_wait_q4: number;
  elective_wait_change_pct: number;
  vacancy_rate_pct: number;
  burnout_index: number;
  clinical_posts_fte: number;
  peer_best_id: string;
  peer_best_alos_days: number;
  bed_days_wasted: number;
  alos_bed_days_wasted: number;
  forecast_icu_next_q: number;
  forecast_ed4hr_next_q: number;
  pressure_level: 'Critical' | 'Elevated' | 'Stable';
  workforce_risk: 'High Risk' | 'Watch' | 'Stable';
  medicines_annual_spend_gbp: number;
  medicines_annual_waste_gbp: number;
  medicines_annual_co2e_tonnes: number;
}

export interface OverviewData {
  headline: HeadlineMetrics;
  model_constants: {
    bed_utilization_capture_rate: number;
    co2e_kg_per_bed_day: number;
    cost_per_bed_day_gbp: number;
  };
  dates: DatePeriod[];
  country_rankings: CountryRanking[];
  act_on_first: RegionSummary[];
  regions: RegionSummary[];
}

export interface ForecastBand {
  point: number;
  lower: number;
  upper: number;
  trend_per_q: number;
}

export interface RegionForecast {
  region_id: string;
  history: {
    date_id: string;
    icu: number;
    ed4hr: number;
    wait: number;
  }[];
  next_quarter: {
    date_id: string;
    icu: ForecastBand;
    ed4hr: ForecastBand;
    wait: ForecastBand;
    pressure_level: 'Critical' | 'Elevated' | 'Stable';
  };
}

export interface WasteItem {
  waste_rank: number;
  region_id: string;
  region_name: string;
  country_code: string;
  country_name: string;
  alos_days: number;
  peer_best_alos_days: number;
  peer_best_id: string;
  readmission_30d_pct: number;
  peer_best_readmission_pct: number;
  annual_admissions: number;
  alos_bed_days_wasted: number;
  readm_bed_days_wasted: number;
  total_bed_days_wasted: number;
  potential_patients_gained: number;
  potential_co2e_tonnes: number;
  potential_gbp_saved: number;
}

export interface PeerMatchEntry {
  region: RegionSummary;
  domestic_peer: RegionSummary;
  global_peer: RegionSummary;
  deltas_vs_domestic: {
    alos_diff: number;
    readmission_diff: number;
    icu_diff: number;
    ed4hr_diff: number;
    vacancy_diff: number;
  };
  recommended_focus: string;
}

export interface WasteAndPeersData {
  waste_ranking: WasteItem[];
  peer_matches: Record<string, PeerMatchEntry>;
}

export interface WorkforceRegion {
  region_id: string;
  region_name: string;
  country_code: string;
  country_name: string;
  clinical_posts_fte: number;
  vacancy_rate_pct: number;
  burnout_index: number;
  burnout_delta_2yr: number;
  sickness_absence_pct: number;
  weekly_overtime_hours: number;
  predicted_next_year_vacancy_pct: number;
  predicted_vacancy_change_pct: number;
  risk_tier: 'High Risk' | 'Watch' | 'Stable';
  history: {
    year: number;
    fte: number;
    vacancy: number;
    burnout: number;
    sickness: number;
    overtime: number;
  }[];
}

export interface WorkforceData {
  correlation: {
    pearson_r_lagged_burnout_to_vacancy: number;
    slope_vacancy_pct_per_burnout_pt: number;
    pair_count: number;
    region_count: number;
    years_range: string;
    caveat: string;
  };
  regions: WorkforceRegion[];
}

export interface MedicinesData {
  published_figures: {
    england_total_bill_gbp: number;
    england_annual_waste_gbp: number;
    england_waste_pct: number;
    england_medicines_emissions_share_pct: number;
    england_medicines_co2e_tonnes: number;
    england_inhalers_emissions_share_pct: number;
    source_citation: string;
    allocation_assumption: string;
  };
  uk_regional_allocation: {
    region_id: string;
    region_name: string;
    population: number;
    population_share_pct: number;
    allocated_spend_gbp: number;
    allocated_waste_gbp: number;
    allocated_co2e_tonnes: number;
    potential_10pct_cut_gbp: number;
    potential_10pct_cut_co2e_tonnes: number;
  }[];
  nhsbsa_categories: {
    bnf_chapter_code: string;
    medicine_group: string;
    clinical_area: string;
    annual_england_spend_gbp: number;
    estimated_annual_waste_gbp: number;
    waste_share_pct: number;
    annual_co2e_tonnes: number;
    over_ordering_risk: 'High' | 'Medium' | 'Low';
    recommended_intervention: string;
  }[];
  usaid_supply_chain: {
    country_code: string;
    country_name: string;
    commodity_group: string;
    shipment_mode: string;
    annual_shipment_value_usd: number;
    freight_markup_pct: number;
    expiry_spoilage_risk_pct: number;
    recommended_intervention: string;
  }[];
}

export type AuditDecision = 'Approved' | 'Edited & Approved' | 'Rejected';

export interface AuditLogEntry {
  id: string;
  timestampIso: string;
  reviewer: string;
  regionId: string;
  regionName: string;
  decision: AuditDecision;
  beforeSummary: string;
  afterSummary: string;
  patientsGained: number;
  bedDaysSaved: number;
  poundsSavedGbp: number;
  co2eAvoidedTonnes: number;
  rationale: string;
}
