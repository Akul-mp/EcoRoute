"""Eco-Impact Twin Engine.

Conforms to Section 7 & 12:
- Pairs high-impact destination and transport choices with lower-impact twins.
- Modes: substitutes private diesel SUV / petrol car with electric rail or KSRTC EV bus.
- Destinations: redirects from over-visited hotspots to resilient, community-managed alternatives
  (WITHOUT recommending fragile pristine zones merely to offload tourists!).
- Strict anti-greenwashing rule: Never advertises an alternative as greener if its calculated
  emissions are equal or higher.
"""
from typing import Dict, Any, Optional
from app.services.emissions_service import EmissionsService
from app.providers.routing import haversine_km

# Curated, ecologically vetted Twin Pairings for destinations across India
# Key: baseline destination slug -> Twin alternative details
TWIN_PAIRINGS = {
    "mullayanagiri-peak": {
        "twin_name": "Kudremukh Foothill Tea & Coffee Heritage Trail",
        "twin_slug": "kudremukh-foothill-trail",
        "twin_category": "Trekking & Cultural Heritage",
        "twin_lat": 13.2200,
        "twin_lng": 75.2500,
        "recommended_mode": "electric_rail",  # Train to Kadur/Birur + Electric bus
        "crowd_dispersal_benefit": "Diverts vehicular bottleneck traffic from narrow Mullayanagiri ghats to community trails.",
        "environmental_reason": "Reduces summit soil erosion and plastic litter at peak while supporting indigenous coffee grower cooperatives.",
        "activity_similarity": "High scenic Western Ghats misty viewpoints, walking trails, and coffee estate biodiversity."
    },
    "bandipur-tiger-reserve": {
        "twin_name": "Kabini Buffer Community Conservation Reserve",
        "twin_slug": "kabini-community-reserve",
        "twin_category": "Wildlife & Wetland Conservation",
        "twin_lat": 11.9200,
        "twin_lng": 76.2800,
        "recommended_mode": "electric_bus",
        "crowd_dispersal_benefit": "Eases intense safari vehicle density in Bandipur core while supporting Kuruba tribal community guides.",
        "environmental_reason": "Avoids nighttime highway disruption on NH-766 while generating direct livelihood for buffer-zone villagers.",
        "activity_similarity": "Wildlife birding, elephant herd observation, and ethical guided nature interpretation."
    },
    "gokarna-coastal": {
        "twin_name": "Apsarakonda Sacred Coastal Grove & Falls",
        "twin_slug": "apsarakonda-coastal-grove",
        "twin_category": "Nature & Coastal Heritage",
        "twin_lat": 14.3600,
        "twin_lng": 74.4500,
        "recommended_mode": "electric_rail",  # Konkan Railway
        "crowd_dispersal_benefit": "Avoids severe plastic waste and unregulated party boat crowding at Gokarna Om Beach.",
        "environmental_reason": "Protects fragile olive ridley turtle nesting sands while highlighting sacred grove biodiversity.",
        "activity_similarity": "Ocean panorama, estuary mangrove walk, and natural freshwater plunge pools."
    },
    "corbett-tiger-reserve": {
        "twin_name": "Pawalgarh Conservation Reserve & Kosi Buffer",
        "twin_slug": "pawalgarh-buffer",
        "twin_category": "Wildlife & Shivalik Forests",
        "twin_lat": 29.4500,
        "twin_lng": 79.1200,
        "recommended_mode": "electric_rail",  # Vande Bharat to Kathgodam + EV shuttle
        "crowd_dispersal_benefit": "Relieves massive diesel gypsy safari congestion in Dhikala core zone.",
        "environmental_reason": "Preserves tiger movement corridors without high-decibel motor intrusion; supports Kumaoni rural homestays.",
        "activity_similarity": "Dense Sal forest canopy birding, tranquil river walking trails, and pugmark tracking."
    },
    "ranthambore-tiger-reserve": {
        "twin_name": "Mukundra Hills Tiger Buffer & Chambal Gorge",
        "twin_slug": "mukundra-chambal",
        "twin_category": "Wildlife & River Ecosystems",
        "twin_lat": 24.8500,
        "twin_lng": 75.8000,
        "recommended_mode": "electric_rail",  # High-speed electrified Delhi-Mumbai rail to Kota
        "crowd_dispersal_benefit": "Disperses high safari vehicle queuing at Sawai Madhopur entry gates.",
        "environmental_reason": "Protects Chambal gharial sanctuaries and reduces vehicular carbon load in dry deciduous tiger habitats.",
        "activity_similarity": "Clifftop tiger valley viewpoints, river safari for endangered gharials, and rock art exploration."
    },
    "munnar-cloud-forest": {
        "twin_name": "Chinnar Wildlife Sanctuary & Marayoor Sandalwood Trail",
        "twin_slug": "chinnar-marayoor",
        "twin_category": "Nature & Rainshadow Forest",
        "twin_lat": 10.3100,
        "twin_lng": 77.2100,
        "recommended_mode": "electric_bus",  # KSRTC EV bus from Ernakulam/Coimbatore
        "crowd_dispersal_benefit": "Diverts traffic jams and commercial plastic accumulation from overcrowded Munnar town.",
        "environmental_reason": "Safeguards endangered Grizzled Giant Squirrel habitat while empowering Muthuvan indigenous tribal guides.",
        "activity_similarity": "Misty mountain passes, prehistoric dolmens, wild river treks, and rare high-elevation orchid spotting."
    },
    "kaas-plateau": {
        "twin_name": "Thoseghar Waterfalls & Chalkewadi Wind Plateau",
        "twin_slug": "chalkewadi-plateau",
        "twin_category": "Nature & Clean Energy Landscape",
        "twin_lat": 17.5900,
        "twin_lng": 73.8400,
        "recommended_mode": "carpool_ev",
        "crowd_dispersal_benefit": "Dramatically reduces human foot trampling on Kaas Plateau's delicate endemic flowering laterite crust.",
        "environmental_reason": "Demonstrates renewable wind energy integration alongside Sahyadri monsoon cascade conservation.",
        "activity_similarity": "Panoramic mountain plateau walks, seasonal monsoon waterfalls, and basalt flora observation."
    },
    "spiti-valley": {
        "twin_name": "Tirthan Valley & Great Himalayan Biosphere Buffer",
        "twin_slug": "tirthan-ghnp",
        "twin_category": "Trekking & Alpine Forest",
        "twin_lat": 31.6400,
        "twin_lng": 77.4400,
        "recommended_mode": "electric_rail",  # Electrified rail to Chandigarh + shared EV transit
        "crowd_dispersal_benefit": "Minimizes carbon-heavy high-altitude 4x4 vehicular emissions across fragile Himalayan passes.",
        "environmental_reason": "Preserves UNESCO World Heritage western Himalayan temperate forest with community trout river conservation.",
        "activity_similarity": "High-altitude mountain serenity, traditional wooden architecture homestays, and crystal river trekking."
    },
    "ooty-nilgiris": {
        "twin_name": "Kotagiri Tea Highlands & Longwood Shola Forest",
        "twin_slug": "kotagiri-longwood-shola",
        "twin_category": "Montane Shola & Organic Tea Heritage",
        "twin_lat": 11.4300,
        "twin_lng": 76.8800,
        "recommended_mode": "electric_rail",
        "crowd_dispersal_benefit": "Bypasses heavy commercial tourist bus congestion in central Ooty and Doddabetta junction.",
        "environmental_reason": "Protects Longwood Shola, the last undisturbed primary rainforest pocket in the Nilgiris, and supports Kota tribal artisans.",
        "activity_similarity": "Misty tea estate ridges, Catherine Falls panorama, and serene shola birding walks."
    }
}



class EcoTwinService:
    """Service for comparing baseline travel choices with environmentally resilient Eco-Twins."""

    @classmethod
    def generate_twin_comparison(
        cls,
        baseline_dest_name: str,
        baseline_slug: str,
        baseline_lat: float,
        baseline_lng: float,
        origin_lat: float = 12.9716,
        origin_lng: float = 77.5946,
        baseline_mode: str = "diesel_suv",
        baseline_occupancy: int = 1
    ) -> Dict[str, Any]:
        """
        Calculates baseline vs twin impact metrics.
        """
        # Calculate baseline route distance and emissions
        base_dist = round(haversine_km(origin_lat, origin_lng, baseline_lat, baseline_lng) * 1.30, 1)
        base_em_res = EmissionsService.calculate_leg_emissions(base_dist, baseline_mode, baseline_occupancy)
        base_dur = int(round((base_dist / 55.0) * 60.0))

        # Check for specific curated twin, else create a mode-optimized twin for same destination
        pairing = TWIN_PAIRINGS.get(baseline_slug)
        if pairing:
            twin_name = pairing["twin_name"]
            twin_lat = pairing["twin_lat"]
            twin_lng = pairing["twin_lng"]
            twin_mode = pairing["recommended_mode"]
            twin_rationale = pairing["environmental_reason"]
            crowd_benefit = pairing["crowd_dispersal_benefit"]
            activity_sim = pairing["activity_similarity"]
            twin_dist = round(haversine_km(origin_lat, origin_lng, twin_lat, twin_lng) * 1.30, 1)
        else:
            # Transit-mode twin for the same destination (e.g. train instead of SUV)
            twin_name = f"{baseline_dest_name} (Via Electric Rail & Clean Transit)"
            twin_lat = baseline_lat
            twin_lng = baseline_lng
            twin_mode = "electric_rail"
            twin_rationale = "Switches private internal-combustion journey to electrified mass rail transit."
            crowd_benefit = "Reduces private vehicle congestion and parking pressure at entrance checkpoints."
            activity_sim = "Identical destination activities with a substantially cleaner transit journey."
            twin_dist = base_dist

        twin_em_res = EmissionsService.calculate_leg_emissions(twin_dist, twin_mode, occupancy=1)
        twin_speed = 75.0 if "rail" in twin_mode else 45.0
        twin_dur = int(round((twin_dist / twin_speed) * 60.0))

        # Anti-greenwashing comparison check
        comparison = EmissionsService.compare_itineraries(
            base_dist, baseline_mode, baseline_occupancy,
            twin_dist, twin_mode, alternative_occupancy=1
        )

        return {
            "baseline": {
                "destination_name": baseline_dest_name,
                "mode": baseline_mode,
                "distance_km": base_dist,
                "duration_minutes": base_dur,
                "emissions_kg_co2e": base_em_res.emissions_kg_co2e,
                "factor_used": base_em_res.factor_used,
                "status_message": base_em_res.status_message
            },
            "twin": {
                "destination_name": twin_name,
                "mode": twin_mode,
                "distance_km": twin_dist,
                "duration_minutes": twin_dur,
                "emissions_kg_co2e": twin_em_res.emissions_kg_co2e,
                "factor_used": twin_em_res.factor_used,
                "status_message": twin_em_res.status_message
            },
            "comparison": {
                "is_twin_truly_greener": comparison["is_alternative_greener"],
                "emissions_saved_kg_co2e": comparison["savings_co2e_kg"],
                "reduction_percentage": comparison["savings_percentage"],
                "twin_rationale": twin_rationale,
                "crowd_dispersal_benefit": crowd_benefit,
                "activity_similarity": activity_sim,
                "scientific_assurance": (
                    f"Twin saves {comparison['savings_co2e_kg']} kg CO2e ({comparison['savings_percentage']}%) "
                    "per passenger based on CEA and DEFRA verified conversion factors."
                    if comparison["is_alternative_greener"] else
                    "Twin alternative does not show verified emissions savings; not marked as greener."
                )
            }
        }
