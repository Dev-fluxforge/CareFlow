export interface SeededWhatIf {
  region_id: string;
  region_name: string;
  peer_best_id: string;
  baseline_alos_days: number;
  target_alos_days: number;
  medicines_waste_cut_pct: number;
  readmission_cut_pp: number;
  assumed_bed_occupancy_pct: number;
  turnover_capture_pct: number;
}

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
  aggregation_rule: string;
  uk_elective_waits_2019_weeks: number;
  uk_elective_waits_2024_weeks: number;
  uk_elective_wait_change_pct: number;
  uk_recovery_rank: number;
  uk_avg_alos_days: number;
  uk_best_alos_days: number;
  uk_best_region_id: string;
  uk_best_region_name: string;
  uk_worst_region_id: string;
  uk_worst_region_name: string;
  uk_readmission_30d_pct: number;
  uk_vacancy_rate_pct: number;
  uk_burnout_index: number;
  uk_clinical_vacancy_text: string;
  uk_total_beds_estimated: number;
  uk_estimated_admissions_annual: number;
  uk_patients_gained_pct_if_best: number;
  uk_patients_gained_count_if_best: number;
  uk_co2e_avoided_kt_if_best: number;
  uk_bed_days_saved_if_best: number;
  workforce_pair_count: number;
  workforce_years_range: string;
  seeded_what_if: SeededWhatIf;
}

export interface DatePeriod {
  date_id: string;
  year: string;
  quarter: string;
  period_label: string;
  pandemic_phase: string;
  is_acute_pandemic: boolean;
}

export interface CountryRanking {
  country_code: string;
  country_name: string;
  eu_member: boolean;
  income_group: string;
  who_region: string;
  waits_2019_weeks: number;
  waits_2021_weeks: number;
  waits_2024_weeks: number;
  wait_change_pct: number;
  recovery_rank_worst_first: number;
}

export interface RegionSummary {
  system_id: string;
  region_id: string;
  region_name: string;
  area_type: string;
  country_code: string;
  country_name: string;
  eu_member: boolean;
  income_group: string;
  who_region: string;
  population: number;
  population_thousands: number;
  hospitals: number;
  beds_per_1000: number;
  total_beds: number;
  annual_admissions: number;
  alos_days: number;
  readmission_30d_pct: number;
  icu_occupancy_pct: number;
  ed_4hr_pct: number;
  elective_wait_weeks_latest: number;
  elective_wait_q4_weeks: number;
  elective_wait_change_pct: number;
  health_spend_per_capita_usd: number;
  vacancy_rate_pct: number;
  burnout_index: number;
  doctors_per_1000: number;
  nurses_per_1000: number;
  international_recruit_pct: number;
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
    assumed_bed_occupancy: number;
    bed_utilization_capture_rate: number;
    co2e_kg_per_bed_day: number;
    cost_per_bed_day_gbp: number;
    avg_readmission_stay_days: number;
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
  seasonal_adjustment: boolean;
  seasonality_note: string;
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
  total_beds: number;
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
  doctors_per_1000: number;
  nurses_per_1000: number;
  international_recruit_pct: number;
  vacancy_rate_pct: number;
  burnout_index: number;
  burnout_delta_2yr: number;
  predicted_next_year_vacancy_pct: number;
  predicted_vacancy_change_pct: number;
  risk_tier: 'High Risk' | 'Watch' | 'Stable';
  history: {
    year: number;
    doctors_per_1000: number;
    nurses_per_1000: number;
    vacancy_rate_pct: number;
    burnout_index: number;
    international_recruit_pct: number;
  }[];
}

export interface WorkforceData {
  correlation: {
    pearson_r_same_year: number;
    pearson_r_lagged_burnout_to_vacancy: number;
    slope_vacancy_pct_per_burnout_pt: number;
    mean_burnout_latest: number;
    pair_count: number;
    same_year_pair_count: number;
    region_count: number;
    years_range: string;
    caveat: string;
  };
  thresholds: {
    scale: string;
    rule: string;
    burnout_p50: number;
    burnout_p75: number;
    vacancy_p75: number;
    vacancy_p90: number;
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

export interface EvidenceData {
  aggregation_rule: string;
  icu_pandemic: {
    global_pre_pandemic_pct: number;
    global_acute_pandemic_pct: number;
    global_change_pp: number;
    uk_row: {
      country_code: string;
      country_name: string;
      pre_pandemic_icu_pct: number;
      acute_pandemic_icu_pct: number;
      change_pp: number;
    };
    summary_note: string;
    countries: {
      country_code: string;
      country_name: string;
      pre_pandemic_icu_pct: number;
      acute_pandemic_icu_pct: number;
      change_pp: number;
    }[];
  };
  ed_quarters: {
    steepest_drop_quarter: {
      year_quarter: string;
      pandemic_phase: string;
      is_acute_pandemic: boolean;
      global_ed_4hr_pct: number;
      uk_ed_4hr_pct: number;
      qoq_change_pp: number;
    };
    lowest_quarter: {
      year_quarter: string;
      pandemic_phase: string;
      is_acute_pandemic: boolean;
      global_ed_4hr_pct: number;
      uk_ed_4hr_pct: number;
      qoq_change_pp: number;
    };
    summary_note: string;
    quarters: {
      year_quarter: string;
      pandemic_phase: string;
      is_acute_pandemic: boolean;
      global_ed_4hr_pct: number;
      uk_ed_4hr_pct: number;
      qoq_change_pp: number;
    }[];
  };
  elective_2019_vs_2021: {
    uk_row: {
      country_code: string;
      country_name: string;
      waits_2019_weeks: number;
      waits_2021_weeks: number;
      diff_weeks: number;
      pct_change: number;
    };
    countries: {
      country_code: string;
      country_name: string;
      waits_2019_weeks: number;
      waits_2021_weeks: number;
      diff_weeks: number;
      pct_change: number;
    }[];
  };
  uk_vs_eu_yearly: {
    year: number;
    uk_wait_weeks: number;
    eu_wait_weeks: number;
    uk_spend_usd: number;
    eu_spend_usd: number;
    uk_vacancy_pct: number;
    eu_vacancy_pct: number;
  }[];
  burnout_yearly: {
    peak_year: number;
    peak_global_burnout: number;
    peak_uk_burnout: number;
    rows: {
      year: number;
      global_burnout: number;
      uk_burnout: number;
      global_vacancy_pct: number;
      uk_vacancy_pct: number;
    }[];
  };
  burnout_vacancy_relationship: {
    same_year_r: number;
    same_year_n: number;
    lagged_1yr_r: number;
    lagged_1yr_n: number;
    cross_sectional_2024_r: number;
    summary_note: string;
    scatter_latest: {
      region_id: string;
      country_code: string;
      burnout_index: number;
      vacancy_rate_pct: number;
    }[];
  };
  post_2022_burnout: {
    cutoff_rule: string;
    uk_2022: number;
    uk_2024: number;
    uk_change: number;
    other_high_income_2022: number;
    other_high_income_2024: number;
    other_high_income_change: number;
    high_income_countries: {
      country_code: string;
      country_name: string;
      burnout_2022: number;
      burnout_2024: number;
      change: number;
    }[];
  };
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
