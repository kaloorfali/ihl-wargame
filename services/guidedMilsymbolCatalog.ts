// Generated from the Spatial Illusions unit generator, https://www.spatialillusions.com/. See THIRD_PARTY_NOTICES.md.

export interface GuidedSymbolOption {
    value: string;
    label: string;
    subtext?: string;
    remarks?: string;
}

export interface GuidedSymbolSet {
    value: string;
    label: string;
    mainIcons: GuidedSymbolOption[];
    modifier1: GuidedSymbolOption[];
    modifier2: GuidedSymbolOption[];
}

export const GUIDED_SYMBOL_SETS: GuidedSymbolSet[] = [
    {
        "value": "01",
        "label": "Air",
        "mainIcons": [
            {
                "value": "000000",
                "label": "Unspecified"
            },
            {
                "value": "110000",
                "label": "Military",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "110100",
                "label": "Fixed Wing"
            },
            {
                "value": "110101",
                "label": "Medical Evacuation (MEDEVAC)"
            },
            {
                "value": "110102",
                "label": "Attack/Strike"
            },
            {
                "value": "110103",
                "label": "Bomber"
            },
            {
                "value": "110104",
                "label": "Fighter"
            },
            {
                "value": "110105",
                "label": "Fighter/Bomber"
            },
            {
                "value": "110107",
                "label": "Cargo"
            },
            {
                "value": "110108",
                "label": "Electronic Combat (EC)/Jammer"
            },
            {
                "value": "110109",
                "label": "Tanker"
            },
            {
                "value": "110110",
                "label": "Patrol"
            },
            {
                "value": "110111",
                "label": "Reconnaissance"
            },
            {
                "value": "110112",
                "label": "Trainer"
            },
            {
                "value": "110113",
                "label": "Utility"
            },
            {
                "value": "110114",
                "label": "Vertical or Short Take-off and Landing (VSTOL)"
            },
            {
                "value": "110115",
                "label": "Airborne Command Post (ACP)"
            },
            {
                "value": "110116",
                "label": "Airborne Early Warning (AEW)"
            },
            {
                "value": "110117",
                "label": "Antisurface Warfare"
            },
            {
                "value": "110118",
                "label": "Antisubmarine Warfare"
            },
            {
                "value": "110119",
                "label": "Communications"
            },
            {
                "value": "110120",
                "label": "Combat Search and Rescue (CSAR)"
            },
            {
                "value": "110121",
                "label": "Electronic Support (ES)"
            },
            {
                "value": "110122",
                "label": "Government"
            },
            {
                "value": "110123",
                "label": "Mine Countermeasures (MCM)"
            },
            {
                "value": "110124",
                "label": "Personnel Recovery"
            },
            {
                "value": "110125",
                "label": "Search and Rescue"
            },
            {
                "value": "110126",
                "label": "Special Operations Forces"
            },
            {
                "value": "110127",
                "label": "Ultra Light"
            },
            {
                "value": "110128",
                "label": "Photographic Reconnaissance"
            },
            {
                "value": "110129",
                "label": "Very Important Person (VIP)"
            },
            {
                "value": "110130",
                "label": "Suppression of Enemy Air Defense"
            },
            {
                "value": "110131",
                "label": "Passenger"
            },
            {
                "value": "110132",
                "label": "Escort"
            },
            {
                "value": "110133",
                "label": "Electronic Attack (EA)"
            },
            {
                "value": "110200",
                "label": "Rotary Wing"
            },
            {
                "value": "110300",
                "label": "Unmanned Aircraft (UA) / Unmanned Aerial Vehicle (UAV) / Unmanned Aircraft System (UAS) / Remotely Piloted Vehicle (RPV)"
            },
            {
                "value": "110400",
                "label": "Vertical-Takeoff UAV (VT-UAV)"
            },
            {
                "value": "110500",
                "label": "Lighter Than Air"
            },
            {
                "value": "110600",
                "label": "Airship"
            },
            {
                "value": "110700",
                "label": "Tethered Lighter than Air"
            },
            {
                "value": "120000",
                "label": "Civilian",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "120100",
                "label": "Fixed Wing"
            },
            {
                "value": "120200",
                "label": "Rotary Wing"
            },
            {
                "value": "120300",
                "label": "Unmanned Aircraft (UA) / Unmanned Aerial Vehicle (UAV) / Unmanned Aircraft System (UAS) / Remotely Piloted Vehicle (RPV)"
            },
            {
                "value": "120400",
                "label": "Lighter Than Air"
            },
            {
                "value": "120500",
                "label": "Airship"
            },
            {
                "value": "120600",
                "label": "Tethered Lighter than Air"
            },
            {
                "value": "120700",
                "label": "Medical Evacuation (MEDEVAC)"
            },
            {
                "value": "130000",
                "label": "Weapon",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "130100",
                "label": "Bomb"
            },
            {
                "value": "130200",
                "label": "Decoy"
            },
            {
                "value": "140000",
                "label": "Manual Track",
                "subtext": "Manual Track"
            }
        ],
        "modifier1": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "13",
                "label": "Government",
                "subtext": "Aircraft Type"
            },
            {
                "value": "09",
                "label": "Passenger",
                "subtext": "Aircraft Type"
            },
            {
                "value": "06",
                "label": "Tanker",
                "subtext": "Aircraft Type"
            },
            {
                "value": "10",
                "label": "Ultra Light",
                "subtext": "Aircraft Type"
            },
            {
                "value": "107",
                "label": "Armored",
                "subtext": "Capability"
            },
            {
                "value": "106",
                "label": "Attack or Attack/Strike",
                "subtext": "Capability"
            },
            {
                "value": "108",
                "label": "Ballistic Missile/Ballistic Missile Defense Shooter",
                "subtext": "Capability"
            },
            {
                "value": "109",
                "label": "Bridge/Bridging",
                "subtext": "Capability"
            },
            {
                "value": "110",
                "label": "Cargo",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Close Protection",
                "subtext": "Capability"
            },
            {
                "value": "121",
                "label": "Combat",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Command and Control",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Command Post Node",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Crowd and Riot Control",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "164",
                "label": "Directed Energy",
                "subtext": "Capability"
            },
            {
                "value": "166",
                "label": "Electromagnetic",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Explosive Ordnance Disposal",
                "subtext": "Capability"
            },
            {
                "value": "133",
                "label": "Guided Missile",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Intelligence Surveillance Reconnaissance",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Joint Network Node",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "126",
                "label": "Maintenance",
                "subtext": "Capability"
            },
            {
                "value": "127",
                "label": "Medevac/Medic/Medical",
                "subtext": "Capability"
            },
            {
                "value": "113",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "134",
                "label": "Other Guided Missile",
                "subtext": "Capability"
            },
            {
                "value": "135",
                "label": "Petroleum/Petroleum Oil and Lubricants",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Retransmission Site",
                "subtext": "Capability"
            },
            {
                "value": "128",
                "label": "Search and Rescue",
                "subtext": "Capability"
            },
            {
                "value": "129",
                "label": "Security",
                "subtext": "Capability"
            },
            {
                "value": "130",
                "label": "Sniper",
                "subtext": "Capability"
            },
            {
                "value": "131",
                "label": "Special Operations Forces",
                "subtext": "Capability"
            },
            {
                "value": "132",
                "label": "Special Weapons and Tactics (SWAT)",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Utility",
                "subtext": "Capability"
            },
            {
                "value": "136",
                "label": "Water",
                "subtext": "Capability"
            },
            {
                "value": "137",
                "label": "Weapon or Weapons",
                "subtext": "Capability"
            },
            {
                "value": "139",
                "label": "Biological",
                "subtext": "CBRN"
            },
            {
                "value": "138",
                "label": "Chemical",
                "subtext": "CBRN"
            },
            {
                "value": "142",
                "label": "Decontamination",
                "subtext": "CBRN"
            },
            {
                "value": "141",
                "label": "Nuclear",
                "subtext": "CBRN"
            },
            {
                "value": "140",
                "label": "Radiological",
                "subtext": "CBRN"
            },
            {
                "value": "145",
                "label": "Accident",
                "subtext": "Composite Loss or Incident Qualifier"
            },
            {
                "value": "146",
                "label": "Assassination",
                "subtext": "Crime"
            },
            {
                "value": "147",
                "label": "Execution",
                "subtext": "Crime"
            },
            {
                "value": "165",
                "label": "Hijacker",
                "subtext": "Crime"
            },
            {
                "value": "148",
                "label": "Kidnapping",
                "subtext": "Crime"
            },
            {
                "value": "149",
                "label": "Piracy",
                "subtext": "Crime"
            },
            {
                "value": "150",
                "label": "Rape",
                "subtext": "Crime"
            },
            {
                "value": "11",
                "label": "Airborne Command Post (ACP)",
                "subtext": "Military Aircraft Type"
            },
            {
                "value": "12",
                "label": "Airborne Early Warning (AEW)",
                "subtext": "Military Aircraft Type"
            },
            {
                "value": "02",
                "label": "Bomber",
                "subtext": "Military Aircraft Type"
            },
            {
                "value": "04",
                "label": "Fighter",
                "subtext": "Military Aircraft Type"
            },
            {
                "value": "33",
                "label": "Fighter/Bomber",
                "subtext": "Military Aircraft Type"
            },
            {
                "value": "05",
                "label": "Interceptor",
                "subtext": "Military Aircraft Type"
            },
            {
                "value": "32",
                "label": "Antisurface Warfare",
                "subtext": "Military Mission Area"
            },
            {
                "value": "30",
                "label": "Combat Search and Rescue (CSAR)",
                "subtext": "Military Mission Area"
            },
            {
                "value": "35",
                "label": "Electronic Attack (EA)",
                "subtext": "Military Mission Area"
            },
            {
                "value": "16",
                "label": "Electronic Combat (EC)/Jammer",
                "subtext": "Military Mission Area"
            },
            {
                "value": "24",
                "label": "Electronic Support (ES)",
                "subtext": "Military Mission Area"
            },
            {
                "value": "31",
                "label": "Suppression of Enemy Air Defenses",
                "subtext": "Military Mission Area"
            },
            {
                "value": "151",
                "label": "Antisubmarine Warfare",
                "subtext": "Mission Area"
            },
            {
                "value": "38",
                "label": "ASW Helo- LAMPS",
                "subtext": "Mission Area"
            },
            {
                "value": "39",
                "label": "ASW Helo- SH-60R",
                "subtext": "Mission Area"
            },
            {
                "value": "23",
                "label": "Communications",
                "subtext": "Mission Area"
            },
            {
                "value": "152",
                "label": "Escort",
                "subtext": "Mission Area"
            },
            {
                "value": "34",
                "label": "Intensive Care",
                "subtext": "Mission Area"
            },
            {
                "value": "153",
                "label": "Mine Countermeasures",
                "subtext": "Mission Area"
            },
            {
                "value": "154",
                "label": "Mine Warfare",
                "subtext": "Mission Area",
                "remarks": "APP-06 uses 'MW'"
            },
            {
                "value": "36",
                "label": "Multi-Mission",
                "subtext": "Mission Area"
            },
            {
                "value": "17",
                "label": "Patrol",
                "subtext": "Mission Area"
            },
            {
                "value": "21",
                "label": "Personnel Recovery",
                "subtext": "Mission Area"
            },
            {
                "value": "20",
                "label": "Photographic (Reconnaissance)",
                "subtext": "Mission Area"
            },
            {
                "value": "18",
                "label": "Reconnaissance",
                "subtext": "Mission Area"
            },
            {
                "value": "155",
                "label": "Surface Warfare",
                "subtext": "Mission area"
            },
            {
                "value": "19",
                "label": "Trainer",
                "subtext": "Mission Area"
            },
            {
                "value": "29",
                "label": "Very Important Person (VIP) Transport",
                "subtext": "Mission Area"
            },
            {
                "value": "102",
                "label": "Fixed Wing",
                "subtext": "Mobility",
                "remarks": "Not used by USAF"
            },
            {
                "value": "101",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tilt-Rotor",
                "subtext": "Mobility"
            },
            {
                "value": "100",
                "label": "Unmanned Aircraft (UA)/ Unmanned Aerial Vehicle (UAV)/ Unmanned Aircraft System (UAS)/ Remote Piloted Vehicle (RPV)",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "VSTOL/VTOL or Helicopter Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "143",
                "label": "Civilian",
                "subtext": "Organization"
            },
            {
                "value": "144",
                "label": "Government Organization / Government Organization Member",
                "subtext": "Organization"
            },
            {
                "value": "163",
                "label": "Battalion",
                "subtext": "Support Level"
            },
            {
                "value": "119",
                "label": "Brigade",
                "subtext": "Support Level"
            },
            {
                "value": "156",
                "label": "Command",
                "subtext": "Support Level"
            },
            {
                "value": "157",
                "label": "Company",
                "subtext": "Support Level"
            },
            {
                "value": "158",
                "label": "Platoon/Detachment",
                "subtext": "Support Level"
            },
            {
                "value": "159",
                "label": "Regiment Group",
                "subtext": "Support Level"
            },
            {
                "value": "160",
                "label": "Section",
                "subtext": "Support Level"
            },
            {
                "value": "161",
                "label": "Squad",
                "subtext": "Support Level"
            },
            {
                "value": "162",
                "label": "Team/Crew",
                "subtext": "Support Level"
            }
        ],
        "modifier2": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "110",
                "label": "Autonomous Control",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Close Range",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Expendable",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "121",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Light and Medium",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Long Range",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Medical Bed",
                "subtext": "Capability"
            },
            {
                "value": "119",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Medium Range",
                "subtext": "Capability"
            },
            {
                "value": "113",
                "label": "Mountain",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Multifunctional",
                "subtext": "Capability"
            },
            {
                "value": "102",
                "label": "Railroad/Railway",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Remotely Piloted",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Security Force Assistance",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Short Range",
                "subtext": "Capability"
            },
            {
                "value": "100",
                "label": "Airborne",
                "subtext": "Mobility"
            },
            {
                "value": "101",
                "label": "Bicycle Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "107",
                "label": "Fixed Wing",
                "subtext": "Mobility"
            },
            {
                "value": "109",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "108",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Ski",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tracked",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "Wheeled (Limited Cross Country)",
                "subtext": "Mobility"
            },
            {
                "value": "106",
                "label": "Wheeled X (Cross Country)",
                "subtext": "Mobility"
            },
            {
                "value": "06",
                "label": "Boom and Drogue",
                "subtext": "Re-Fueling Capability",
                "remarks": "Used with tanker only."
            },
            {
                "value": "04",
                "label": "Boom-Only",
                "subtext": "Re-Fueling Capability",
                "remarks": "Used with tanker only."
            },
            {
                "value": "05",
                "label": "Drogue-Only",
                "subtext": "Re-Fueling Capability",
                "remarks": "Used with tanker only."
            },
            {
                "value": "11",
                "label": "Downlinked",
                "subtext": "Track Link Availability"
            }
        ]
    },
    {
        "value": "02",
        "label": "Air missile",
        "mainIcons": [
            {
                "value": "000000",
                "label": "Unspecified"
            },
            {
                "value": "110000",
                "label": "Missile"
            }
        ],
        "modifier1": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "01",
                "label": "Air",
                "subtext": "Launch Origin"
            },
            {
                "value": "04",
                "label": "Space",
                "subtext": "Launch Origin"
            },
            {
                "value": "03",
                "label": "Subsurface",
                "subtext": "Launch Origin"
            },
            {
                "value": "02",
                "label": "Surface",
                "subtext": "Launch Origin"
            },
            {
                "value": "05",
                "label": "Anti-Ballistic",
                "subtext": "Missile Class"
            },
            {
                "value": "06",
                "label": "Ballistic",
                "subtext": "Missile Class"
            },
            {
                "value": "07",
                "label": "Cruise",
                "subtext": "Missile Class"
            },
            {
                "value": "09",
                "label": "Hypersonic",
                "subtext": "Missile Class"
            },
            {
                "value": "08",
                "label": "Interceptor",
                "subtext": "Missile Class"
            }
        ],
        "modifier2": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "110",
                "label": "Autonomous Control",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Close Range",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Expendable",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "121",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Light and Medium",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Long Range",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Medical Bed",
                "subtext": "Capability"
            },
            {
                "value": "119",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Medium Range",
                "subtext": "Capability"
            },
            {
                "value": "113",
                "label": "Mountain",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Multifunctional",
                "subtext": "Capability"
            },
            {
                "value": "102",
                "label": "Railroad/Railway",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Remotely Piloted",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Security Force Assistance",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Short Range",
                "subtext": "Capability"
            },
            {
                "value": "01",
                "label": "Air",
                "subtext": "Missile Destination"
            },
            {
                "value": "04",
                "label": "Space",
                "subtext": "Missile Destination"
            },
            {
                "value": "03",
                "label": "Subsurface",
                "subtext": "Missile Destination"
            },
            {
                "value": "02",
                "label": "Surface",
                "subtext": "Missile Destination"
            },
            {
                "value": "16",
                "label": "Intercontinental",
                "subtext": "Missile Range",
                "remarks": "5500km or greater."
            },
            {
                "value": "14",
                "label": "Intermediate Range",
                "subtext": "Missile Range",
                "remarks": "1000km to 3500km. Typically used in reference to ballistic missile"
            },
            {
                "value": "15",
                "label": "Long Range",
                "subtext": "Missile Range",
                "remarks": "3500km to 5500km."
            },
            {
                "value": "13",
                "label": "Medium Range",
                "subtext": "Missile Range",
                "remarks": "1000km to 3500km. Typically used in reference to surface-to-air missile"
            },
            {
                "value": "12",
                "label": "Short Range",
                "subtext": "Missile Range",
                "remarks": "1000km or less."
            },
            {
                "value": "05",
                "label": "Launched",
                "subtext": "Missile Status"
            },
            {
                "value": "10",
                "label": "Evolved Sea Sparrow Missile (ESSM)",
                "subtext": "Missile Type-AAW",
                "remarks": "Used with INTERCEPTOR modifier 1 only."
            },
            {
                "value": "11",
                "label": "Rolling Airframe Missile (RAM)",
                "subtext": "Missile Type-AAW",
                "remarks": "Used with INTERCEPTOR modifier 1 only."
            },
            {
                "value": "08",
                "label": "Standard Missile-2 (SM-2)",
                "subtext": "Missile Type-AAW",
                "remarks": "Used with INTERCEPTOR modifier 1 only."
            },
            {
                "value": "09",
                "label": "Standard Missile-6 (SM-6)",
                "subtext": "Missile Type-AAW",
                "remarks": "Used with INTERCEPTOR modifier 1 only."
            },
            {
                "value": "07",
                "label": "Patriot",
                "subtext": "Missile Type-BMD",
                "remarks": "Used with INTERCEPTOR modifier 1 only."
            },
            {
                "value": "100",
                "label": "Airborne",
                "subtext": "Mobility"
            },
            {
                "value": "101",
                "label": "Bicycle Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "107",
                "label": "Fixed Wing",
                "subtext": "Mobility"
            },
            {
                "value": "109",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "108",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Ski",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tracked",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "Wheeled (Limited Cross Country)",
                "subtext": "Mobility"
            },
            {
                "value": "106",
                "label": "Wheeled X (Cross Country)",
                "subtext": "Mobility"
            }
        ]
    },
    {
        "value": "05",
        "label": "Space",
        "mainIcons": [
            {
                "value": "000000",
                "label": "Unspecified"
            },
            {
                "value": "110000",
                "label": "Military"
            },
            {
                "value": "110100",
                "label": "Space Vehicle"
            },
            {
                "value": "110200",
                "label": "Re-Entry Vehicle"
            },
            {
                "value": "110300",
                "label": "Planet Lander"
            },
            {
                "value": "110400",
                "label": "Orbiter Shuttle"
            },
            {
                "value": "110500",
                "label": "Capsule"
            },
            {
                "value": "110600",
                "label": "Satellite, General"
            },
            {
                "value": "110700",
                "label": "Satellite"
            },
            {
                "value": "110800",
                "label": "Antisatellite Weapon"
            },
            {
                "value": "110900",
                "label": "Astronomical Satellite"
            },
            {
                "value": "111000",
                "label": "Biosatellite"
            },
            {
                "value": "111100",
                "label": "Communications Satellite"
            },
            {
                "value": "111200",
                "label": "Earth Observation Satellite"
            },
            {
                "value": "111300",
                "label": "Miniaturized Satellite"
            },
            {
                "value": "111400",
                "label": "Navigational Satellite"
            },
            {
                "value": "111500",
                "label": "Reconnaissance Satellite"
            },
            {
                "value": "111600",
                "label": "Space Station"
            },
            {
                "value": "111700",
                "label": "Tethered Satellite"
            },
            {
                "value": "111800",
                "label": "Weather Satellite"
            },
            {
                "value": "111900",
                "label": "Space Launched Vehicle (SLV)"
            },
            {
                "value": "120000",
                "label": "Civilian",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "120100",
                "label": "Orbiter Shuttle"
            },
            {
                "value": "120200",
                "label": "Capsule"
            },
            {
                "value": "120300",
                "label": "Satellite"
            },
            {
                "value": "120400",
                "label": "Astronomical Satellite"
            },
            {
                "value": "120500",
                "label": "Biosatellite"
            },
            {
                "value": "120600",
                "label": "Communications Satellite"
            },
            {
                "value": "120700",
                "label": "Earth Observation Satellite"
            },
            {
                "value": "120800",
                "label": "Miniaturized Satellite"
            },
            {
                "value": "120900",
                "label": "Navigational Satellite"
            },
            {
                "value": "121000",
                "label": "Space Station"
            },
            {
                "value": "121100",
                "label": "Tethered Satellite"
            },
            {
                "value": "121200",
                "label": "Weather Satellite"
            },
            {
                "value": "121300",
                "label": "Planetary Lander"
            },
            {
                "value": "121400",
                "label": "Space Vehicle"
            },
            {
                "value": "130000",
                "label": "Manual Track"
            }
        ],
        "modifier1": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "107",
                "label": "Armored",
                "subtext": "Capability"
            },
            {
                "value": "106",
                "label": "Attack or Attack/Strike",
                "subtext": "Capability"
            },
            {
                "value": "108",
                "label": "Ballistic Missile/Ballistic Missile Defense Shooter",
                "subtext": "Capability"
            },
            {
                "value": "109",
                "label": "Bridge/Bridging",
                "subtext": "Capability"
            },
            {
                "value": "110",
                "label": "Cargo",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Close Protection",
                "subtext": "Capability"
            },
            {
                "value": "121",
                "label": "Combat",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Command and Control",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Command Post Node",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Crowd and Riot Control",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "164",
                "label": "Directed Energy",
                "subtext": "Capability"
            },
            {
                "value": "166",
                "label": "Electromagnetic",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Explosive Ordnance Disposal",
                "subtext": "Capability"
            },
            {
                "value": "133",
                "label": "Guided Missile",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Intelligence Surveillance Reconnaissance",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Joint Network Node",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "126",
                "label": "Maintenance",
                "subtext": "Capability"
            },
            {
                "value": "127",
                "label": "Medevac/Medic/Medical",
                "subtext": "Capability"
            },
            {
                "value": "113",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "134",
                "label": "Other Guided Missile",
                "subtext": "Capability"
            },
            {
                "value": "135",
                "label": "Petroleum/Petroleum Oil and Lubricants",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Retransmission Site",
                "subtext": "Capability"
            },
            {
                "value": "128",
                "label": "Search and Rescue",
                "subtext": "Capability"
            },
            {
                "value": "129",
                "label": "Security",
                "subtext": "Capability"
            },
            {
                "value": "130",
                "label": "Sniper",
                "subtext": "Capability"
            },
            {
                "value": "131",
                "label": "Special Operations Forces",
                "subtext": "Capability"
            },
            {
                "value": "132",
                "label": "Special Weapons and Tactics (SWAT)",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Utility",
                "subtext": "Capability"
            },
            {
                "value": "136",
                "label": "Water",
                "subtext": "Capability"
            },
            {
                "value": "137",
                "label": "Weapon or Weapons",
                "subtext": "Capability"
            },
            {
                "value": "139",
                "label": "Biological",
                "subtext": "CBRN"
            },
            {
                "value": "138",
                "label": "Chemical",
                "subtext": "CBRN"
            },
            {
                "value": "142",
                "label": "Decontamination",
                "subtext": "CBRN"
            },
            {
                "value": "141",
                "label": "Nuclear",
                "subtext": "CBRN"
            },
            {
                "value": "140",
                "label": "Radiological",
                "subtext": "CBRN"
            },
            {
                "value": "145",
                "label": "Accident",
                "subtext": "Composite Loss or Incident Qualifier"
            },
            {
                "value": "146",
                "label": "Assassination",
                "subtext": "Crime"
            },
            {
                "value": "147",
                "label": "Execution",
                "subtext": "Crime"
            },
            {
                "value": "165",
                "label": "Hijacker",
                "subtext": "Crime"
            },
            {
                "value": "148",
                "label": "Kidnapping",
                "subtext": "Crime"
            },
            {
                "value": "149",
                "label": "Piracy",
                "subtext": "Crime"
            },
            {
                "value": "150",
                "label": "Rape",
                "subtext": "Crime"
            },
            {
                "value": "151",
                "label": "Antisubmarine Warfare",
                "subtext": "Mission Area"
            },
            {
                "value": "152",
                "label": "Escort",
                "subtext": "Mission Area"
            },
            {
                "value": "153",
                "label": "Mine Countermeasures",
                "subtext": "Mission Area"
            },
            {
                "value": "154",
                "label": "Mine Warfare",
                "subtext": "Mission Area",
                "remarks": "APP-06 uses 'MW'"
            },
            {
                "value": "155",
                "label": "Surface Warfare",
                "subtext": "Mission area"
            },
            {
                "value": "102",
                "label": "Fixed Wing",
                "subtext": "Mobility",
                "remarks": "Not used by USAF"
            },
            {
                "value": "101",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tilt-Rotor",
                "subtext": "Mobility"
            },
            {
                "value": "100",
                "label": "Unmanned Aircraft (UA)/ Unmanned Aerial Vehicle (UAV)/ Unmanned Aircraft System (UAS)/ Remote Piloted Vehicle (RPV)",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "VSTOL/VTOL or Helicopter Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "05",
                "label": "Geostationary Orbit (GO)",
                "subtext": "Orbit"
            },
            {
                "value": "04",
                "label": "Geosynchronous Orbit (GSO)",
                "subtext": "Orbit"
            },
            {
                "value": "03",
                "label": "High Earth Orbit (HEO)",
                "subtext": "Orbit"
            },
            {
                "value": "01",
                "label": "Low Earth Orbit (LEO)",
                "subtext": "Orbit"
            },
            {
                "value": "02",
                "label": "Medium Earth Orbit (MEO)",
                "subtext": "Orbit"
            },
            {
                "value": "06",
                "label": "Molniya Orbit (MO)",
                "subtext": "Orbit"
            },
            {
                "value": "143",
                "label": "Civilian",
                "subtext": "Organization"
            },
            {
                "value": "144",
                "label": "Government Organization / Government Organization Member",
                "subtext": "Organization"
            },
            {
                "value": "163",
                "label": "Battalion",
                "subtext": "Support Level"
            },
            {
                "value": "119",
                "label": "Brigade",
                "subtext": "Support Level"
            },
            {
                "value": "156",
                "label": "Command",
                "subtext": "Support Level"
            },
            {
                "value": "157",
                "label": "Company",
                "subtext": "Support Level"
            },
            {
                "value": "158",
                "label": "Platoon/Detachment",
                "subtext": "Support Level"
            },
            {
                "value": "159",
                "label": "Regiment Group",
                "subtext": "Support Level"
            },
            {
                "value": "160",
                "label": "Section",
                "subtext": "Support Level"
            },
            {
                "value": "161",
                "label": "Squad",
                "subtext": "Support Level"
            },
            {
                "value": "162",
                "label": "Team/Crew",
                "subtext": "Support Level"
            }
        ],
        "modifier2": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "06",
                "label": "Electromagnetic Warfare (ASAT)",
                "remarks": "Only used with Anti-Satellite Weapon Main Icon."
            },
            {
                "value": "110",
                "label": "Autonomous Control",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Close Range",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Expendable",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "07",
                "label": "High Power Microwave (ASAT)",
                "subtext": "Capability",
                "remarks": "Only used with Anti-Satellite Weapon Main Icon."
            },
            {
                "value": "08",
                "label": "Laser (ASAT)",
                "subtext": "Capability",
                "remarks": "Only used with Anti-Satellite Weapon Main Icon."
            },
            {
                "value": "121",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Light and Medium",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Long Range",
                "subtext": "Capability"
            },
            {
                "value": "10",
                "label": "Maintenance",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Medical Bed",
                "subtext": "Capability"
            },
            {
                "value": "119",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Medium Range",
                "subtext": "Capability"
            },
            {
                "value": "09",
                "label": "Mine (ASAT)",
                "subtext": "Capability",
                "remarks": "Only used with Anti-Satellite Weapon Main Icon."
            },
            {
                "value": "113",
                "label": "Mountain",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Multifunctional",
                "subtext": "Capability"
            },
            {
                "value": "102",
                "label": "Railroad/Railway",
                "subtext": "Capability"
            },
            {
                "value": "11",
                "label": "Refuel",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Remotely Piloted",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Security Force Assistance",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Short Range",
                "subtext": "Capability"
            },
            {
                "value": "12",
                "label": "Tug",
                "subtext": "Capability"
            },
            {
                "value": "100",
                "label": "Airborne",
                "subtext": "Mobility"
            },
            {
                "value": "101",
                "label": "Bicycle Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "107",
                "label": "Fixed Wing",
                "subtext": "Mobility"
            },
            {
                "value": "109",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "108",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Ski",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tracked",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "Wheeled (Limited Cross Country)",
                "subtext": "Mobility"
            },
            {
                "value": "106",
                "label": "Wheeled X (Cross Country)",
                "subtext": "Mobility"
            },
            {
                "value": "02",
                "label": "Infrared",
                "subtext": "Sensor",
                "remarks": "Only used with satellite icons."
            },
            {
                "value": "01",
                "label": "Optical",
                "subtext": "Sensor",
                "remarks": "Only used with satellite icons."
            },
            {
                "value": "03",
                "label": "Radar",
                "subtext": "Sensor",
                "remarks": "Only used with satellite icons."
            },
            {
                "value": "04",
                "label": "Signals Intelligence (SIGINT)",
                "subtext": "Sensor",
                "remarks": "Only used with satellite icons."
            }
        ]
    },
    {
        "value": "06",
        "label": "Space Missile",
        "mainIcons": [
            {
                "value": "000000",
                "label": "Unspecified"
            },
            {
                "value": "110000",
                "label": "Missile"
            }
        ],
        "modifier1": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "02",
                "label": "Space",
                "subtext": "Launch Origin"
            },
            {
                "value": "01",
                "label": "Ballistic",
                "subtext": "Missile Class"
            },
            {
                "value": "04",
                "label": "Hypersonic",
                "subtext": "Missile Class"
            },
            {
                "value": "03",
                "label": "Interceptor",
                "subtext": "Missile Class"
            }
        ],
        "modifier2": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "110",
                "label": "Autonomous Control",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Close Range",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Expendable",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "121",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Light and Medium",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Long Range",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Medical Bed",
                "subtext": "Capability"
            },
            {
                "value": "119",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Medium Range",
                "subtext": "Capability"
            },
            {
                "value": "113",
                "label": "Mountain",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Multifunctional",
                "subtext": "Capability"
            },
            {
                "value": "102",
                "label": "Railroad/Railway",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Remotely Piloted",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Security Force Assistance",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Short Range",
                "subtext": "Capability"
            },
            {
                "value": "12",
                "label": "Space",
                "subtext": "Launch Origin"
            },
            {
                "value": "13",
                "label": "Close Range (CRBM)",
                "subtext": "Missile Range"
            },
            {
                "value": "05",
                "label": "Intercontinental",
                "subtext": "Missile Range",
                "remarks": "5500km or greater."
            },
            {
                "value": "03",
                "label": "Intermediate Range",
                "subtext": "Missile Range",
                "remarks": "1000km to 3500km."
            },
            {
                "value": "04",
                "label": "Long Range",
                "subtext": "Missile Range",
                "remarks": "3500km to 5500km."
            },
            {
                "value": "02",
                "label": "Medium Range",
                "subtext": "Missile Range",
                "remarks": "1000km to 3500km."
            },
            {
                "value": "01",
                "label": "Short Range",
                "subtext": "Missile Range",
                "remarks": "1000km or less."
            },
            {
                "value": "06",
                "label": "Arrow",
                "subtext": "Missile Type-BMD",
                "remarks": "Used with Interceptor modifier 1 only."
            },
            {
                "value": "14",
                "label": "Debris",
                "subtext": "Missile Type-BMD"
            },
            {
                "value": "07",
                "label": "Ground-Based Interceptor (GBI)",
                "subtext": "Missile Type-BMD",
                "remarks": "Used with Interceptor modifier 1 only."
            },
            {
                "value": "08",
                "label": "Patriot",
                "subtext": "Missile Type-BMD",
                "remarks": "Used with Interceptor modifier 1 only."
            },
            {
                "value": "10",
                "label": "Standard Missile - 3 (SM-3)",
                "subtext": "Missile Type-BMD",
                "remarks": "Used with Interceptor modifier 1 only."
            },
            {
                "value": "09",
                "label": "Standard Missile Terminal Phase (SM-T)",
                "subtext": "Missile Type-BMD",
                "remarks": "Used with Interceptor modifier 1 only."
            },
            {
                "value": "11",
                "label": "Terminal High Altitude Area Defense (THAAD)",
                "subtext": "Missile Type-BMD",
                "remarks": "Used with Interceptor modifier 1 only."
            },
            {
                "value": "15",
                "label": "Unknown",
                "subtext": "Missile Type-BMD"
            },
            {
                "value": "100",
                "label": "Airborne",
                "subtext": "Mobility"
            },
            {
                "value": "101",
                "label": "Bicycle Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "107",
                "label": "Fixed Wing",
                "subtext": "Mobility"
            },
            {
                "value": "109",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "108",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Ski",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tracked",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "Wheeled (Limited Cross Country)",
                "subtext": "Mobility"
            },
            {
                "value": "106",
                "label": "Wheeled X (Cross Country)",
                "subtext": "Mobility"
            }
        ]
    },
    {
        "value": "10",
        "label": "Land unit",
        "mainIcons": [
            {
                "value": "000000",
                "label": "Unspecified"
            },
            {
                "value": "110000",
                "label": "Command and Control",
                "remarks": "Reserved for Amplifier field Special Headquarters."
            },
            {
                "value": "110100",
                "label": "Broadcast Transmitter Antennae"
            },
            {
                "value": "110200",
                "label": "Civil Affairs"
            },
            {
                "value": "110300",
                "label": "Civil-Military Cooperation"
            },
            {
                "value": "110400",
                "label": "Information Operations"
            },
            {
                "value": "110500",
                "label": "Liaison"
            },
            {
                "value": "110501",
                "label": "Reconnaissance and Liaison Element"
            },
            {
                "value": "110600",
                "label": "Military Information Support Operations (MISO)"
            },
            {
                "value": "110601",
                "label": "Broadcast Transmitter Antennae"
            },
            {
                "value": "110700",
                "label": "Radio"
            },
            {
                "value": "110800",
                "label": "Radio Relay"
            },
            {
                "value": "110900",
                "label": "Radio Teletype Center"
            },
            {
                "value": "111000",
                "label": "Signal"
            },
            {
                "value": "111001",
                "label": "Radio"
            },
            {
                "value": "111002",
                "label": "Radio Relay"
            },
            {
                "value": "111003",
                "label": "Teletype"
            },
            {
                "value": "111005",
                "label": "Video Imagery (Combat Camera)"
            },
            {
                "value": "111200",
                "label": "Video Imagery (Combat Camera)"
            },
            {
                "value": "111300",
                "label": "Space"
            },
            {
                "value": "111400",
                "label": "Special Troops"
            },
            {
                "value": "111500",
                "label": "Multi-Domain Operations"
            },
            {
                "value": "120000",
                "label": "Movement and Maneuver",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "120100",
                "label": "Air Assault with Organic Lift"
            },
            {
                "value": "120200",
                "label": "Air Traffic Services/Airfield Operations"
            },
            {
                "value": "120400",
                "label": "Antitank/Antiarmor"
            },
            {
                "value": "120401",
                "label": "Armored"
            },
            {
                "value": "120402",
                "label": "Motorized"
            },
            {
                "value": "120500",
                "label": "Armor /Mechanized"
            },
            {
                "value": "120501",
                "label": "Reconnaissance/Cavalry/Scout"
            },
            {
                "value": "120502",
                "label": "Amphibious"
            },
            {
                "value": "120600",
                "label": "Army Aviation/Aviation Rotary Wing"
            },
            {
                "value": "120601",
                "label": "Reconnaissance"
            },
            {
                "value": "120700",
                "label": "Aviation Composite"
            },
            {
                "value": "120800",
                "label": "Aviation Fixed Wing"
            },
            {
                "value": "120801",
                "label": "Reconnaissance"
            },
            {
                "value": "120900",
                "label": "Combat"
            },
            {
                "value": "121000",
                "label": "Combined Arms"
            },
            {
                "value": "121100",
                "label": "Infantry"
            },
            {
                "value": "121101",
                "label": "Amphibious"
            },
            {
                "value": "121102",
                "label": "Armored/Mechanized/Tracked"
            },
            {
                "value": "121103",
                "label": "Main Gun System"
            },
            {
                "value": "121104",
                "label": "Motorized"
            },
            {
                "value": "121105",
                "label": "Infantry Fighting Vehicle"
            },
            {
                "value": "121106",
                "label": "Mobile Gun System"
            },
            {
                "value": "121200",
                "label": "Observer"
            },
            {
                "value": "121300",
                "label": "Reconnaissance/Cavalry/Scout"
            },
            {
                "value": "121301",
                "label": "Reconnaissance and Surveillance"
            },
            {
                "value": "121302",
                "label": "Marine"
            },
            {
                "value": "121303",
                "label": "Motorized"
            },
            {
                "value": "121400",
                "label": "Sea Air Land (SEAL)"
            },
            {
                "value": "121500",
                "label": "Sniper"
            },
            {
                "value": "121600",
                "label": "Surveillance"
            },
            {
                "value": "121700",
                "label": "Special Forces"
            },
            {
                "value": "121800",
                "label": "Special Operations Forces (SOF)"
            },
            {
                "value": "121801",
                "label": "Fixed Wing MISO"
            },
            {
                "value": "121802",
                "label": "Ground"
            },
            {
                "value": "121805",
                "label": "Underwater Demolition"
            },
            {
                "value": "121900",
                "label": "Unmanned Aerial Systems"
            },
            {
                "value": "122000",
                "label": "Ranger"
            },
            {
                "value": "130000",
                "label": "Fires",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "130100",
                "label": "Air Defense"
            },
            {
                "value": "130101",
                "label": "Main Gun System"
            },
            {
                "value": "130102",
                "label": "Missile"
            },
            {
                "value": "130103",
                "label": "Air and Missile Defense"
            },
            {
                "value": "130200",
                "label": "Air/Land Naval Gunfire Liaison"
            },
            {
                "value": "130300",
                "label": "Field Artillery"
            },
            {
                "value": "130301",
                "label": "Self-propelled",
                "subtext": "Fires - Field Artillery",
                "remarks": "Removed from 2525E"
            },
            {
                "value": "130400",
                "label": "Field Artillery Observer"
            },
            {
                "value": "130500",
                "label": "Joint Fire Support"
            },
            {
                "value": "130600",
                "label": "Meteorological"
            },
            {
                "value": "130700",
                "label": "Missile"
            },
            {
                "value": "130800",
                "label": "Mortar"
            },
            {
                "value": "130802",
                "label": "Self-Propelled Wheeled"
            },
            {
                "value": "130900",
                "label": "Survey"
            },
            {
                "value": "140000",
                "label": "Protection",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "140100",
                "label": "Chemical Biological Radiological Nuclear Defense"
            },
            {
                "value": "140102",
                "label": "Motorized"
            },
            {
                "value": "140103",
                "label": "Reconnaissance"
            },
            {
                "value": "140105",
                "label": "Reconnaissance Equipped"
            },
            {
                "value": "140106",
                "label": "Chemical, Biological, Radiological, Nuclear, and High-Yield Explosives"
            },
            {
                "value": "140200",
                "label": "Combat Support (Maneuver Enhancement)"
            },
            {
                "value": "140300",
                "label": "Criminal Investigation Division"
            },
            {
                "value": "140400",
                "label": "Diving"
            },
            {
                "value": "140500",
                "label": "Dog"
            },
            {
                "value": "140600",
                "label": "Drilling"
            },
            {
                "value": "140700",
                "label": "Engineer"
            },
            {
                "value": "140701",
                "label": "Mechanized"
            },
            {
                "value": "140702",
                "label": "Motorized"
            },
            {
                "value": "140703",
                "label": "Reconnaissance"
            },
            {
                "value": "140800",
                "label": "Explosive Ordnance Disposal (EOD)"
            },
            {
                "value": "140900",
                "label": "Field Camp Construction"
            },
            {
                "value": "141000",
                "label": "Fire Fighting/Fire Protection"
            },
            {
                "value": "141100",
                "label": "Geospatial Support/Geospatial Information Support"
            },
            {
                "value": "141200",
                "label": "Military Police"
            },
            {
                "value": "141300",
                "label": "Mine"
            },
            {
                "value": "141400",
                "label": "Mine Clearing"
            },
            {
                "value": "141500",
                "label": "Mine Launching"
            },
            {
                "value": "141600",
                "label": "Mine Laying"
            },
            {
                "value": "141700",
                "label": "Security"
            },
            {
                "value": "141702",
                "label": "Motorized"
            },
            {
                "value": "141800",
                "label": "Search and Rescue"
            },
            {
                "value": "141801",
                "label": "Isolated Personnel"
            },
            {
                "value": "142000",
                "label": "Shore Patrol/Security Police"
            },
            {
                "value": "142100",
                "label": "Topographic/Geospatial"
            },
            {
                "value": "142200",
                "label": "Missile Defense"
            },
            {
                "value": "150000",
                "label": "Intelligence",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "150100",
                "label": "Analysis"
            },
            {
                "value": "150200",
                "label": "Counterintelligence"
            },
            {
                "value": "150300",
                "label": "Direction Finding"
            },
            {
                "value": "150400",
                "label": "Electronic Ranging"
            },
            {
                "value": "150500",
                "label": "Electronic Warfare"
            },
            {
                "value": "150501",
                "label": "Analysis"
            },
            {
                "value": "150502",
                "label": "Direction Finding"
            },
            {
                "value": "150503",
                "label": "Intercept"
            },
            {
                "value": "150504",
                "label": "Jamming"
            },
            {
                "value": "150505",
                "label": "Search"
            },
            {
                "value": "150600",
                "label": "Intercept (Search and Recording)"
            },
            {
                "value": "150700",
                "label": "Interrogation"
            },
            {
                "value": "150800",
                "label": "Jamming"
            },
            {
                "value": "150900",
                "label": "Joint Intelligence Center"
            },
            {
                "value": "151000",
                "label": "Military Intelligence"
            },
            {
                "value": "151100",
                "label": "Search"
            },
            {
                "value": "151200",
                "label": "Sensor"
            },
            {
                "value": "151300",
                "label": "Military History"
            },
            {
                "value": "160000",
                "label": "Sustainment"
            },
            {
                "value": "160100",
                "label": "Administrative"
            },
            {
                "value": "160200",
                "label": "All Classes of Supply"
            },
            {
                "value": "160400",
                "label": "Ammunition"
            },
            {
                "value": "160500",
                "label": "Band"
            },
            {
                "value": "160501",
                "label": "Army Music"
            },
            {
                "value": "160600",
                "label": "Combat Service Support"
            },
            {
                "value": "160700",
                "label": "Finance"
            },
            {
                "value": "160800",
                "label": "Judge Advocate General"
            },
            {
                "value": "160900",
                "label": "Labor"
            },
            {
                "value": "161000",
                "label": "Laundry/Bath"
            },
            {
                "value": "161100",
                "label": "Maintenance"
            },
            {
                "value": "161200",
                "label": "Material"
            },
            {
                "value": "161300",
                "label": "Medical"
            },
            {
                "value": "161400",
                "label": "Medical Treatment Facility"
            },
            {
                "value": "161500",
                "label": "Morale, Welfare and Recreation"
            },
            {
                "value": "161600",
                "label": "Mortuary Affairs"
            },
            {
                "value": "161700",
                "label": "Multiple Classes of Supply"
            },
            {
                "value": "161800",
                "label": "NATO Supply Class I"
            },
            {
                "value": "161900",
                "label": "NATO Supply Class II"
            },
            {
                "value": "162000",
                "label": "NATO Supply Class III"
            },
            {
                "value": "162100",
                "label": "NATO Supply Class IV"
            },
            {
                "value": "162200",
                "label": "NATO Supply Class V"
            },
            {
                "value": "162300",
                "label": "Ordnance"
            },
            {
                "value": "162400",
                "label": "Personnel Services"
            },
            {
                "value": "162500",
                "label": "Petroleum, Oil and Lubricants"
            },
            {
                "value": "162800",
                "label": "Public Affairs/Public Information"
            },
            {
                "value": "162900",
                "label": "Quartermaster"
            },
            {
                "value": "163100",
                "label": "Religious Support"
            },
            {
                "value": "163200",
                "label": "Replacement Holding Unit"
            },
            {
                "value": "163500",
                "label": "Joint Information Bureau (JIB)"
            },
            {
                "value": "163600",
                "label": "Transportation"
            },
            {
                "value": "163700",
                "label": "US Supply Class I"
            },
            {
                "value": "164000",
                "label": "US Supply Class IV"
            },
            {
                "value": "164200",
                "label": "US Supply Class VI"
            },
            {
                "value": "164300",
                "label": "US Supply Class VII"
            },
            {
                "value": "164400",
                "label": "US Supply Class VIII"
            },
            {
                "value": "164500",
                "label": "US Supply Class IX"
            },
            {
                "value": "164600",
                "label": "US Supply Class X"
            },
            {
                "value": "164800",
                "label": "Water Purification"
            },
            {
                "value": "164900",
                "label": "Broadcast"
            },
            {
                "value": "165100",
                "label": "Interpreter/Translator"
            },
            {
                "value": "165200",
                "label": "Support"
            },
            {
                "value": "165300",
                "label": "Army Field Support"
            },
            {
                "value": "165400",
                "label": "Contracting Services"
            },
            {
                "value": "165500",
                "label": "Parachute Rigger"
            },
            {
                "value": "165600",
                "label": "Human Resources"
            },
            {
                "value": "170000",
                "label": "Naval",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "170100",
                "label": "Naval"
            },
            {
                "value": "180000",
                "label": "Named Headquarters",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "180100",
                "label": "Allied Command Europe Rapid Reaction Corps (ARRC)"
            },
            {
                "value": "180200",
                "label": "Allied Command Operations"
            },
            {
                "value": "180300",
                "label": "International Security Assistance Force (ISAF)"
            },
            {
                "value": "180400",
                "label": "Multinational (MN)"
            },
            {
                "value": "190000",
                "label": "Emergency Operation"
            },
            {
                "value": "200000",
                "label": "Law Enforcement"
            },
            {
                "value": "200100",
                "label": "Bureau of Alcohol, Tobacco, Firearms and Explosives (ATF) (Department of Justice)"
            },
            {
                "value": "200200",
                "label": "Border Patrol"
            },
            {
                "value": "200300",
                "label": "Customs Service"
            },
            {
                "value": "200400",
                "label": "Drug Enforcement Administration (DEA)"
            },
            {
                "value": "200500",
                "label": "Department of Justice (DOJ)"
            },
            {
                "value": "200600",
                "label": "Federal Bureau of Investigation (FBI)"
            },
            {
                "value": "200700",
                "label": "Police"
            },
            {
                "value": "200800",
                "label": "Prison"
            },
            {
                "value": "200900",
                "label": "United States Secret Service (Treas) (USSS)"
            },
            {
                "value": "201000",
                "label": "Transportation Security Administration (TSA)"
            },
            {
                "value": "201100",
                "label": "Coast Guard"
            },
            {
                "value": "201200",
                "label": "US Marshals Service"
            },
            {
                "value": "201300",
                "label": "Internal Security Force"
            },
            {
                "value": "210000",
                "label": "Cyber"
            }
        ],
        "modifier1": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "98",
                "label": "Headquarters or Headquarters Staff Element"
            },
            {
                "value": "89",
                "label": "Airfield, Aerial Port of Debarkation, or Aerial Port of Embarkation",
                "subtext": "Capability"
            },
            {
                "value": "72",
                "label": "Amphibious Warfare Ship",
                "subtext": "Capability"
            },
            {
                "value": "02",
                "label": "Area",
                "subtext": "Capability"
            },
            {
                "value": "107",
                "label": "Armored",
                "subtext": "Capability"
            },
            {
                "value": "84",
                "label": "Assault",
                "subtext": "Capability"
            },
            {
                "value": "106",
                "label": "Attack or Attack/Strike",
                "subtext": "Capability"
            },
            {
                "value": "108",
                "label": "Ballistic Missile/Ballistic Missile Defense Shooter",
                "subtext": "Capability"
            },
            {
                "value": "04",
                "label": "Biological",
                "subtext": "Capability"
            },
            {
                "value": "05",
                "label": "Border",
                "subtext": "Capability"
            },
            {
                "value": "109",
                "label": "Bridge/Bridging",
                "subtext": "Capability"
            },
            {
                "value": "110",
                "label": "Cargo",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Close Protection",
                "subtext": "Capability"
            },
            {
                "value": "121",
                "label": "Combat",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Command and Control",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Command Post Node",
                "subtext": "Capability"
            },
            {
                "value": "11",
                "label": "Communications Contingency Package",
                "subtext": "Capability"
            },
            {
                "value": "12",
                "label": "Construction",
                "subtext": "Capability"
            },
            {
                "value": "86",
                "label": "Criminal Investigation Division",
                "subtext": "Capability"
            },
            {
                "value": "13",
                "label": "Cross Cultural Communication",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Crowd and Riot Control",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "16",
                "label": "Detention",
                "subtext": "Capability"
            },
            {
                "value": "87",
                "label": "Digital",
                "subtext": "Capability"
            },
            {
                "value": "17",
                "label": "Direct Communications",
                "subtext": "Capability"
            },
            {
                "value": "164",
                "label": "Directed Energy",
                "subtext": "Capability"
            },
            {
                "value": "18",
                "label": "Diving",
                "subtext": "Capability"
            },
            {
                "value": "20",
                "label": "Dog",
                "subtext": "Capability"
            },
            {
                "value": "21",
                "label": "Drilling",
                "subtext": "Capability"
            },
            {
                "value": "22",
                "label": "Electro-Optical",
                "subtext": "Capability"
            },
            {
                "value": "166",
                "label": "Electromagnetic",
                "subtext": "Capability"
            },
            {
                "value": "23",
                "label": "Enhanced",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Explosive Ordnance Disposal",
                "subtext": "Capability"
            },
            {
                "value": "25",
                "label": "Fire Direction Center",
                "subtext": "Capability"
            },
            {
                "value": "26",
                "label": "Force",
                "subtext": "Capability"
            },
            {
                "value": "27",
                "label": "Forward",
                "subtext": "Capability"
            },
            {
                "value": "28",
                "label": "Ground Station Module",
                "subtext": "Capability"
            },
            {
                "value": "133",
                "label": "Guided Missile",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Intelligence Surveillance Reconnaissance",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Joint Network Node",
                "subtext": "Capability"
            },
            {
                "value": "29",
                "label": "Landing Support",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "73",
                "label": "Load Handling System",
                "subtext": "Capability"
            },
            {
                "value": "126",
                "label": "Maintenance",
                "subtext": "Capability"
            },
            {
                "value": "127",
                "label": "Medevac/Medic/Medical",
                "subtext": "Capability"
            },
            {
                "value": "113",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "32",
                "label": "Meteorological",
                "subtext": "Capability"
            },
            {
                "value": "34",
                "label": "Missile",
                "subtext": "Capability"
            },
            {
                "value": "35",
                "label": "Mobile Advisor and Support",
                "subtext": "Capability"
            },
            {
                "value": "36",
                "label": "Mobile Subscriber Equipment",
                "subtext": "Capability"
            },
            {
                "value": "71",
                "label": "Mobility Assault",
                "subtext": "Capability"
            },
            {
                "value": "37",
                "label": "Mobility Support",
                "subtext": "Capability"
            },
            {
                "value": "99",
                "label": "Multi-Domain Operations",
                "subtext": "Capability"
            },
            {
                "value": "39",
                "label": "Multinational",
                "subtext": "Capability"
            },
            {
                "value": "40",
                "label": "Multinational Specialized Unit",
                "subtext": "Capability"
            },
            {
                "value": "41",
                "label": "Multiple Rocket Launcher",
                "subtext": "Capability"
            },
            {
                "value": "42",
                "label": "NATO Medical Role 1",
                "subtext": "Capability"
            },
            {
                "value": "43",
                "label": "NATO Medical Role 2",
                "subtext": "Capability"
            },
            {
                "value": "81",
                "label": "NATO Medical Role 2 Basic",
                "subtext": "Capability"
            },
            {
                "value": "82",
                "label": "NATO Medical Role 2 Enhanced",
                "subtext": "Capability"
            },
            {
                "value": "44",
                "label": "NATO Medical Role 3",
                "subtext": "Capability"
            },
            {
                "value": "45",
                "label": "NATO Medical Role 4",
                "subtext": "Capability"
            },
            {
                "value": "83",
                "label": "NATO Medical Role Forward",
                "subtext": "Capability"
            },
            {
                "value": "46",
                "label": "Naval",
                "subtext": "Capability"
            },
            {
                "value": "88",
                "label": "Network or Network Operations",
                "subtext": "Capability"
            },
            {
                "value": "49",
                "label": "Operations",
                "subtext": "Capability"
            },
            {
                "value": "134",
                "label": "Other Guided Missile",
                "subtext": "Capability"
            },
            {
                "value": "74",
                "label": "Palletized Load System",
                "subtext": "Capability"
            },
            {
                "value": "135",
                "label": "Petroleum/Petroleum Oil and Lubricants",
                "subtext": "Capability"
            },
            {
                "value": "90",
                "label": "Pipeline",
                "subtext": "Capability"
            },
            {
                "value": "91",
                "label": "Postal",
                "subtext": "Capability"
            },
            {
                "value": "50",
                "label": "Radar",
                "subtext": "Capability"
            },
            {
                "value": "51",
                "label": "Radio Frequency Identification (RFID) Interrogator / Sensor",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Retransmission Site",
                "subtext": "Capability"
            },
            {
                "value": "79",
                "label": "Route, Reconnaissance, and Clearance",
                "subtext": "Capability"
            },
            {
                "value": "128",
                "label": "Search and Rescue",
                "subtext": "Capability"
            },
            {
                "value": "129",
                "label": "Security",
                "subtext": "Capability"
            },
            {
                "value": "55",
                "label": "Sensor",
                "subtext": "Capability"
            },
            {
                "value": "57",
                "label": "Signals Intelligence",
                "subtext": "Capability"
            },
            {
                "value": "59",
                "label": "Single Rocket Launcher",
                "subtext": "Capability"
            },
            {
                "value": "60",
                "label": "Smoke",
                "subtext": "Capability"
            },
            {
                "value": "130",
                "label": "Sniper",
                "subtext": "Capability"
            },
            {
                "value": "62",
                "label": "Sound Ranging",
                "subtext": "Capability"
            },
            {
                "value": "131",
                "label": "Special Operations Forces",
                "subtext": "Capability"
            },
            {
                "value": "132",
                "label": "Special Weapons and Tactics (SWAT)",
                "subtext": "Capability"
            },
            {
                "value": "77",
                "label": "Support",
                "subtext": "Capability"
            },
            {
                "value": "65",
                "label": "Survey",
                "subtext": "Capability"
            },
            {
                "value": "66",
                "label": "Tactical Exploitation",
                "subtext": "Capability"
            },
            {
                "value": "01",
                "label": "Tactical Satellite Communications",
                "subtext": "Capability"
            },
            {
                "value": "67",
                "label": "Target Acquisition",
                "subtext": "Capability"
            },
            {
                "value": "68",
                "label": "Topographic/Geospatial",
                "subtext": "Capability"
            },
            {
                "value": "47",
                "label": "Unmanned Aerial Systems (UAS)",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Utility",
                "subtext": "Capability"
            },
            {
                "value": "70",
                "label": "Video Imagery (Combat Camera)",
                "subtext": "Capability"
            },
            {
                "value": "136",
                "label": "Water",
                "subtext": "Capability"
            },
            {
                "value": "56",
                "label": "Weapon",
                "subtext": "Capability"
            },
            {
                "value": "137",
                "label": "Weapon or Weapons",
                "subtext": "Capability"
            },
            {
                "value": "139",
                "label": "Biological",
                "subtext": "CBRN"
            },
            {
                "value": "138",
                "label": "Chemical",
                "subtext": "CBRN"
            },
            {
                "value": "142",
                "label": "Decontamination",
                "subtext": "CBRN"
            },
            {
                "value": "141",
                "label": "Nuclear",
                "subtext": "CBRN"
            },
            {
                "value": "140",
                "label": "Radiological",
                "subtext": "CBRN"
            },
            {
                "value": "145",
                "label": "Accident",
                "subtext": "Composite Loss or Incident Qualifier"
            },
            {
                "value": "146",
                "label": "Assassination",
                "subtext": "Crime"
            },
            {
                "value": "147",
                "label": "Execution",
                "subtext": "Crime"
            },
            {
                "value": "165",
                "label": "Hijacker",
                "subtext": "Crime"
            },
            {
                "value": "148",
                "label": "Kidnapping",
                "subtext": "Crime"
            },
            {
                "value": "149",
                "label": "Piracy",
                "subtext": "Crime"
            },
            {
                "value": "150",
                "label": "Rape",
                "subtext": "Crime"
            },
            {
                "value": "151",
                "label": "Antisubmarine Warfare",
                "subtext": "Mission Area"
            },
            {
                "value": "152",
                "label": "Escort",
                "subtext": "Mission Area"
            },
            {
                "value": "153",
                "label": "Mine Countermeasures",
                "subtext": "Mission Area"
            },
            {
                "value": "154",
                "label": "Mine Warfare",
                "subtext": "Mission Area",
                "remarks": "APP-06 uses 'MW'"
            },
            {
                "value": "155",
                "label": "Surface Warfare",
                "subtext": "Mission area"
            },
            {
                "value": "102",
                "label": "Fixed Wing",
                "subtext": "Mobility",
                "remarks": "Not used by USAF"
            },
            {
                "value": "101",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tilt-Rotor",
                "subtext": "Mobility"
            },
            {
                "value": "100",
                "label": "Unmanned Aircraft (UA)/ Unmanned Aerial Vehicle (UAV)/ Unmanned Aircraft System (UAS)/ Remote Piloted Vehicle (RPV)",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "VSTOL/VTOL or Helicopter Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "143",
                "label": "Civilian",
                "subtext": "Organization"
            },
            {
                "value": "144",
                "label": "Government Organization / Government Organization Member",
                "subtext": "Organization"
            },
            {
                "value": "95",
                "label": "Army or Theater Army",
                "subtext": "Support Level"
            },
            {
                "value": "163",
                "label": "Battalion",
                "subtext": "Support Level"
            },
            {
                "value": "119",
                "label": "Brigade",
                "subtext": "Support Level"
            },
            {
                "value": "156",
                "label": "Command",
                "subtext": "Support Level"
            },
            {
                "value": "157",
                "label": "Company",
                "subtext": "Support Level"
            },
            {
                "value": "96",
                "label": "Corps",
                "subtext": "Support Level"
            },
            {
                "value": "19",
                "label": "Division",
                "subtext": "Support Level"
            },
            {
                "value": "93",
                "label": "Independent Command",
                "subtext": "Support Level"
            },
            {
                "value": "158",
                "label": "Platoon/Detachment",
                "subtext": "Support Level"
            },
            {
                "value": "159",
                "label": "Regiment Group",
                "subtext": "Support Level"
            },
            {
                "value": "160",
                "label": "Section",
                "subtext": "Support Level"
            },
            {
                "value": "161",
                "label": "Squad",
                "subtext": "Support Level"
            },
            {
                "value": "162",
                "label": "Team/Crew",
                "subtext": "Support Level"
            },
            {
                "value": "94",
                "label": "Theater",
                "subtext": "Support Level"
            }
        ],
        "modifier2": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "62",
                "label": "Supply",
                "subtext": "Capability"
            },
            {
                "value": "89",
                "label": "Air Defense",
                "subtext": "Capability"
            },
            {
                "value": "54",
                "label": "Attack",
                "subtext": "Capability"
            },
            {
                "value": "110",
                "label": "Autonomous Control",
                "subtext": "Capability"
            },
            {
                "value": "03",
                "label": "Battle Damage Repair",
                "subtext": "Capability"
            },
            {
                "value": "82",
                "label": "Blood",
                "subtext": "Capability"
            },
            {
                "value": "05",
                "label": "Casualty Staging",
                "subtext": "Capability"
            },
            {
                "value": "06",
                "label": "Clearing",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Close Range",
                "subtext": "Capability"
            },
            {
                "value": "83",
                "label": "Combat and Operational Stress Control",
                "subtext": "Capability"
            },
            {
                "value": "57",
                "label": "Combat Search and Rescue",
                "subtext": "Capability"
            },
            {
                "value": "74",
                "label": "Composite",
                "subtext": "Capability"
            },
            {
                "value": "08",
                "label": "Control",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "09",
                "label": "Decontamination",
                "subtext": "Capability"
            },
            {
                "value": "10",
                "label": "Demolition",
                "subtext": "Capability"
            },
            {
                "value": "11",
                "label": "Dental",
                "subtext": "Capability"
            },
            {
                "value": "12",
                "label": "Digital",
                "subtext": "Capability"
            },
            {
                "value": "13",
                "label": "Enhanced Position Location Reporting System (EPLRS)",
                "subtext": "Capability"
            },
            {
                "value": "14",
                "label": "Equipment",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Expendable",
                "subtext": "Capability"
            },
            {
                "value": "58",
                "label": "Guerilla",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "16",
                "label": "High Altitude",
                "subtext": "Capability"
            },
            {
                "value": "52",
                "label": "High to Low Altitude",
                "subtext": "Capability"
            },
            {
                "value": "28",
                "label": "High to Medium Altitude",
                "subtext": "Capability"
            },
            {
                "value": "18",
                "label": "Intensive Care",
                "subtext": "Capability"
            },
            {
                "value": "17",
                "label": "Intermodal",
                "subtext": "Capability"
            },
            {
                "value": "84",
                "label": "Jamming",
                "subtext": "Capability"
            },
            {
                "value": "20",
                "label": "Laboratory",
                "subtext": "Capability"
            },
            {
                "value": "21",
                "label": "Launcher",
                "subtext": "Capability"
            },
            {
                "value": "121",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Light and Medium",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Long Range",
                "subtext": "Capability"
            },
            {
                "value": "23",
                "label": "Low Altitude",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Medical Bed",
                "subtext": "Capability"
            },
            {
                "value": "119",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "25",
                "label": "Medium Altitude",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Medium Range",
                "subtext": "Capability"
            },
            {
                "value": "53",
                "label": "Medium to Low Altitude",
                "subtext": "Capability"
            },
            {
                "value": "113",
                "label": "Mountain",
                "subtext": "Capability"
            },
            {
                "value": "29",
                "label": "Multi-Channel",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Multifunctional",
                "subtext": "Capability"
            },
            {
                "value": "30",
                "label": "Optical (Flash)",
                "subtext": "Capability"
            },
            {
                "value": "86",
                "label": "Optometry",
                "subtext": "Capability"
            },
            {
                "value": "31",
                "label": "Pack Animal",
                "subtext": "Capability"
            },
            {
                "value": "32",
                "label": "Patient Evacuation Coordination",
                "subtext": "Capability"
            },
            {
                "value": "33",
                "label": "Preventive Maintenance",
                "subtext": "Capability"
            },
            {
                "value": "87",
                "label": "Preventive Medicine",
                "subtext": "Capability"
            },
            {
                "value": "34",
                "label": "Psychological",
                "subtext": "Capability"
            },
            {
                "value": "35",
                "label": "Radio Relay Line of Sight",
                "subtext": "Capability"
            },
            {
                "value": "102",
                "label": "Railroad/Railway",
                "subtext": "Capability"
            },
            {
                "value": "38",
                "label": "Recovery (Maintenance)",
                "subtext": "Capability"
            },
            {
                "value": "37",
                "label": "Recovery (Unmanned Systems)",
                "subtext": "Capability"
            },
            {
                "value": "55",
                "label": "Refuel",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Remotely Piloted",
                "subtext": "Capability"
            },
            {
                "value": "39",
                "label": "Rescue Coordination Center",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Security Force Assistance",
                "subtext": "Capability"
            },
            {
                "value": "75",
                "label": "Shelter",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Short Range",
                "subtext": "Capability"
            },
            {
                "value": "41",
                "label": "Single Channel",
                "subtext": "Capability"
            },
            {
                "value": "44",
                "label": "Strategic",
                "subtext": "Capability"
            },
            {
                "value": "45",
                "label": "Support",
                "subtext": "Capability"
            },
            {
                "value": "72",
                "label": "Surface Deployment and Distribution Command",
                "subtext": "Capability"
            },
            {
                "value": "81",
                "label": "Surgical",
                "subtext": "Capability"
            },
            {
                "value": "46",
                "label": "Tactical",
                "subtext": "Capability"
            },
            {
                "value": "48",
                "label": "Troop",
                "subtext": "Capability"
            },
            {
                "value": "56",
                "label": "Utility",
                "subtext": "Capability"
            },
            {
                "value": "61",
                "label": "Very Heavy",
                "subtext": "Capability"
            },
            {
                "value": "50",
                "label": "Veterinary",
                "subtext": "Capability"
            },
            {
                "value": "59",
                "label": "Air Assault",
                "subtext": "Mobility"
            },
            {
                "value": "100",
                "label": "Airborne",
                "subtext": "Mobility"
            },
            {
                "value": "60",
                "label": "Amphibious",
                "subtext": "Mobility"
            },
            {
                "value": "02",
                "label": "Arctic",
                "subtext": "Mobility"
            },
            {
                "value": "101",
                "label": "Bicycle Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "107",
                "label": "Fixed Wing",
                "subtext": "Mobility"
            },
            {
                "value": "67",
                "label": "Landing Craft",
                "subtext": "Mobility"
            },
            {
                "value": "68",
                "label": "Landing Ship",
                "subtext": "Mobility"
            },
            {
                "value": "66",
                "label": "Launch",
                "subtext": "Mobility"
            },
            {
                "value": "65",
                "label": "Navy Barge, Not Self-Propelled",
                "subtext": "Mobility"
            },
            {
                "value": "64",
                "label": "Navy Barge, Self-Propelled",
                "subtext": "Mobility"
            },
            {
                "value": "73",
                "label": "Noncombatant Generic Vessel",
                "subtext": "Mobility"
            },
            {
                "value": "71",
                "label": "Ocean Going Tug Boat",
                "subtext": "Mobility"
            },
            {
                "value": "40",
                "label": "Riverine",
                "subtext": "Mobility"
            },
            {
                "value": "109",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "108",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "69",
                "label": "Service Craft/Yard",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Ski",
                "subtext": "Mobility"
            },
            {
                "value": "47",
                "label": "Towed",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tracked",
                "subtext": "Mobility"
            },
            {
                "value": "70",
                "label": "Tug Harbor",
                "subtext": "Mobility"
            },
            {
                "value": "49",
                "label": "Vertical or Short Take-Off and Landing (VTOL/VSTOL)",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "Wheeled (Limited Cross Country)",
                "subtext": "Mobility"
            },
            {
                "value": "106",
                "label": "Wheeled X (Cross Country)",
                "subtext": "Mobility"
            }
        ]
    },
    {
        "value": "11",
        "label": "Land civilian unit/Organization",
        "mainIcons": [
            {
                "value": "000000",
                "label": "Unspecified"
            },
            {
                "value": "110000",
                "label": "Civilian",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "110100",
                "label": "Environmental Protection"
            },
            {
                "value": "110200",
                "label": "Government Organization"
            },
            {
                "value": "110300",
                "label": "Individual"
            },
            {
                "value": "110400",
                "label": "Organization or Group"
            },
            {
                "value": "110500",
                "label": "Killing Victim"
            },
            {
                "value": "110600",
                "label": "Killing Victims"
            },
            {
                "value": "110700",
                "label": "Victim of an Attempted Crime"
            },
            {
                "value": "110800",
                "label": "Spy"
            },
            {
                "value": "110900",
                "label": "Composite Loss"
            },
            {
                "value": "111000",
                "label": "Emergency Medical Operation"
            }
        ],
        "modifier1": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "107",
                "label": "Armored",
                "subtext": "Capability"
            },
            {
                "value": "106",
                "label": "Attack or Attack/Strike",
                "subtext": "Capability"
            },
            {
                "value": "108",
                "label": "Ballistic Missile/Ballistic Missile Defense Shooter",
                "subtext": "Capability"
            },
            {
                "value": "109",
                "label": "Bridge/Bridging",
                "subtext": "Capability"
            },
            {
                "value": "110",
                "label": "Cargo",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Close Protection",
                "subtext": "Capability"
            },
            {
                "value": "121",
                "label": "Combat",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Command and Control",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Command Post Node",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Crowd and Riot Control",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "164",
                "label": "Directed Energy",
                "subtext": "Capability"
            },
            {
                "value": "166",
                "label": "Electromagnetic",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Explosive Ordnance Disposal",
                "subtext": "Capability"
            },
            {
                "value": "133",
                "label": "Guided Missile",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Intelligence Surveillance Reconnaissance",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Joint Network Node",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "126",
                "label": "Maintenance",
                "subtext": "Capability"
            },
            {
                "value": "127",
                "label": "Medevac/Medic/Medical",
                "subtext": "Capability"
            },
            {
                "value": "113",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "134",
                "label": "Other Guided Missile",
                "subtext": "Capability"
            },
            {
                "value": "135",
                "label": "Petroleum/Petroleum Oil and Lubricants",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Retransmission Site",
                "subtext": "Capability"
            },
            {
                "value": "128",
                "label": "Search and Rescue",
                "subtext": "Capability"
            },
            {
                "value": "129",
                "label": "Security",
                "subtext": "Capability"
            },
            {
                "value": "130",
                "label": "Sniper",
                "subtext": "Capability"
            },
            {
                "value": "131",
                "label": "Special Operations Forces",
                "subtext": "Capability"
            },
            {
                "value": "132",
                "label": "Special Weapons and Tactics (SWAT)",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Utility",
                "subtext": "Capability"
            },
            {
                "value": "136",
                "label": "Water",
                "subtext": "Capability"
            },
            {
                "value": "137",
                "label": "Weapon or Weapons",
                "subtext": "Capability"
            },
            {
                "value": "139",
                "label": "Biological",
                "subtext": "CBRN"
            },
            {
                "value": "138",
                "label": "Chemical",
                "subtext": "CBRN"
            },
            {
                "value": "142",
                "label": "Decontamination",
                "subtext": "CBRN"
            },
            {
                "value": "141",
                "label": "Nuclear",
                "subtext": "CBRN"
            },
            {
                "value": "140",
                "label": "Radiological",
                "subtext": "CBRN"
            },
            {
                "value": "23",
                "label": "Other",
                "subtext": "Composite Loss"
            },
            {
                "value": "145",
                "label": "Accident",
                "subtext": "Composite Loss or Incident Qualifier"
            },
            {
                "value": "146",
                "label": "Assassination",
                "subtext": "Crime"
            },
            {
                "value": "147",
                "label": "Execution",
                "subtext": "Crime"
            },
            {
                "value": "165",
                "label": "Hijacker",
                "subtext": "Crime"
            },
            {
                "value": "148",
                "label": "Kidnapping",
                "subtext": "Crime"
            },
            {
                "value": "24",
                "label": "Loot",
                "subtext": "Crime"
            },
            {
                "value": "03",
                "label": "Murder Victims",
                "subtext": "Crime"
            },
            {
                "value": "149",
                "label": "Piracy",
                "subtext": "Crime"
            },
            {
                "value": "150",
                "label": "Rape",
                "subtext": "Crime"
            },
            {
                "value": "151",
                "label": "Antisubmarine Warfare",
                "subtext": "Mission Area"
            },
            {
                "value": "152",
                "label": "Escort",
                "subtext": "Mission Area"
            },
            {
                "value": "153",
                "label": "Mine Countermeasures",
                "subtext": "Mission Area"
            },
            {
                "value": "154",
                "label": "Mine Warfare",
                "subtext": "Mission Area",
                "remarks": "APP-06 uses 'MW'"
            },
            {
                "value": "155",
                "label": "Surface Warfare",
                "subtext": "Mission area"
            },
            {
                "value": "102",
                "label": "Fixed Wing",
                "subtext": "Mobility",
                "remarks": "Not used by USAF"
            },
            {
                "value": "101",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tilt-Rotor",
                "subtext": "Mobility"
            },
            {
                "value": "100",
                "label": "Unmanned Aircraft (UA)/ Unmanned Aerial Vehicle (UAV)/ Unmanned Aircraft System (UAS)/ Remote Piloted Vehicle (RPV)",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "VSTOL/VTOL or Helicopter Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "143",
                "label": "Civilian",
                "subtext": "Organization"
            },
            {
                "value": "09",
                "label": "Displaced Person(s), Refugee(s) and Evacuee(s)",
                "subtext": "Organization"
            },
            {
                "value": "10",
                "label": "Foreign Fighter(s)",
                "subtext": "Organization"
            },
            {
                "value": "11",
                "label": "Gang Member or Gang",
                "subtext": "Organization"
            },
            {
                "value": "144",
                "label": "Government Organization / Government Organization Member",
                "subtext": "Organization"
            },
            {
                "value": "13",
                "label": "Leader or Leadership",
                "subtext": "Organization"
            },
            {
                "value": "14",
                "label": "Nongovernmental Organization Member or Nongovernmental Organization",
                "subtext": "Organization"
            },
            {
                "value": "17",
                "label": "Religious or Religious Organization",
                "subtext": "Organization"
            },
            {
                "value": "20",
                "label": "Speaker",
                "subtext": "Organization"
            },
            {
                "value": "18",
                "label": "Targeted Individual or Organization",
                "subtext": "Organization"
            },
            {
                "value": "19",
                "label": "Terrorist or Terrorist Organization",
                "subtext": "Organization"
            },
            {
                "value": "15",
                "label": "Unwilling/Coerced Recruit",
                "subtext": "Organization"
            },
            {
                "value": "16",
                "label": "Willing Recruit",
                "subtext": "Organization"
            },
            {
                "value": "163",
                "label": "Battalion",
                "subtext": "Support Level"
            },
            {
                "value": "119",
                "label": "Brigade",
                "subtext": "Support Level"
            },
            {
                "value": "156",
                "label": "Command",
                "subtext": "Support Level"
            },
            {
                "value": "157",
                "label": "Company",
                "subtext": "Support Level"
            },
            {
                "value": "158",
                "label": "Platoon/Detachment",
                "subtext": "Support Level"
            },
            {
                "value": "159",
                "label": "Regiment Group",
                "subtext": "Support Level"
            },
            {
                "value": "160",
                "label": "Section",
                "subtext": "Support Level"
            },
            {
                "value": "161",
                "label": "Squad",
                "subtext": "Support Level"
            },
            {
                "value": "162",
                "label": "Team/Crew",
                "subtext": "Support Level"
            }
        ],
        "modifier2": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "110",
                "label": "Autonomous Control",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Close Range",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Expendable",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "121",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Light and Medium",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Long Range",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Medical Bed",
                "subtext": "Capability"
            },
            {
                "value": "119",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Medium Range",
                "subtext": "Capability"
            },
            {
                "value": "113",
                "label": "Mountain",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Multifunctional",
                "subtext": "Capability"
            },
            {
                "value": "102",
                "label": "Railroad/Railway",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Remotely Piloted",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Security Force Assistance",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Short Range",
                "subtext": "Capability"
            },
            {
                "value": "100",
                "label": "Airborne",
                "subtext": "Mobility"
            },
            {
                "value": "101",
                "label": "Bicycle Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "107",
                "label": "Fixed Wing",
                "subtext": "Mobility"
            },
            {
                "value": "109",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "108",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Ski",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tracked",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "Wheeled (Limited Cross Country)",
                "subtext": "Mobility"
            },
            {
                "value": "106",
                "label": "Wheeled X (Cross Country)",
                "subtext": "Mobility"
            },
            {
                "value": "01",
                "label": "Leader or Leadership",
                "subtext": "Organization"
            }
        ]
    },
    {
        "value": "15",
        "label": "Land equipment",
        "mainIcons": [
            {
                "value": "000000",
                "label": "Unspecified"
            },
            {
                "value": "110000",
                "label": "Weapon/Weapon System"
            },
            {
                "value": "110100",
                "label": "Rifle"
            },
            {
                "value": "110101",
                "label": "Single Shot Rifle"
            },
            {
                "value": "110102",
                "label": "Semiautomatic Rifle"
            },
            {
                "value": "110103",
                "label": "Automatic Rifle"
            },
            {
                "value": "110200",
                "label": "Machine Gun"
            },
            {
                "value": "110201",
                "label": "Light"
            },
            {
                "value": "110202",
                "label": "Medium"
            },
            {
                "value": "110203",
                "label": "Heavy"
            },
            {
                "value": "110300",
                "label": "Grenade Launcher"
            },
            {
                "value": "110301",
                "label": "Light"
            },
            {
                "value": "110302",
                "label": "Medium"
            },
            {
                "value": "110303",
                "label": "Heavy"
            },
            {
                "value": "110400",
                "label": "Flame Thrower"
            },
            {
                "value": "110500",
                "label": "Air Defense Gun"
            },
            {
                "value": "110501",
                "label": "Light"
            },
            {
                "value": "110502",
                "label": "Medium"
            },
            {
                "value": "110503",
                "label": "Heavy"
            },
            {
                "value": "110600",
                "label": "Antitank Gun"
            },
            {
                "value": "110601",
                "label": "Light"
            },
            {
                "value": "110602",
                "label": "Medium"
            },
            {
                "value": "110603",
                "label": "Heavy"
            },
            {
                "value": "110700",
                "label": "Direct Fire Gun"
            },
            {
                "value": "110701",
                "label": "Light"
            },
            {
                "value": "110702",
                "label": "Medium"
            },
            {
                "value": "110703",
                "label": "Heavy"
            },
            {
                "value": "110800",
                "label": "Recoilless Gun"
            },
            {
                "value": "110801",
                "label": "Light"
            },
            {
                "value": "110802",
                "label": "Medium"
            },
            {
                "value": "110803",
                "label": "Heavy"
            },
            {
                "value": "110900",
                "label": "Howitzer"
            },
            {
                "value": "110901",
                "label": "Light"
            },
            {
                "value": "110902",
                "label": "Medium"
            },
            {
                "value": "110903",
                "label": "Heavy"
            },
            {
                "value": "111000",
                "label": "Missile Launcher"
            },
            {
                "value": "111001",
                "label": "Light"
            },
            {
                "value": "111002",
                "label": "Medium"
            },
            {
                "value": "111003",
                "label": "Heavy"
            },
            {
                "value": "111100",
                "label": "Air Defense Missile Launcher"
            },
            {
                "value": "111101",
                "label": "Light"
            },
            {
                "value": "111102",
                "label": "Light, Light Transporter-Launcher and Radar (TLAR)"
            },
            {
                "value": "111103",
                "label": "Light, Light Tactical Landing Approach Radar (TELAR)"
            },
            {
                "value": "111104",
                "label": "Medium"
            },
            {
                "value": "111105",
                "label": "Medium, TLAR"
            },
            {
                "value": "111106",
                "label": "Medium, TELAR"
            },
            {
                "value": "111107",
                "label": "Heavy"
            },
            {
                "value": "111108",
                "label": "Heavy, TLAR"
            },
            {
                "value": "111109",
                "label": "Heavy, TELAR"
            },
            {
                "value": "111200",
                "label": "Antitank Missile Launcher"
            },
            {
                "value": "111201",
                "label": "Light"
            },
            {
                "value": "111202",
                "label": "Medium"
            },
            {
                "value": "111203",
                "label": "Heavy"
            },
            {
                "value": "111300",
                "label": "Surface-to-Surface Missile Launcher"
            },
            {
                "value": "111301",
                "label": "Light"
            },
            {
                "value": "111302",
                "label": "Medium"
            },
            {
                "value": "111303",
                "label": "Heavy"
            },
            {
                "value": "111400",
                "label": "Mortar"
            },
            {
                "value": "111401",
                "label": "Light"
            },
            {
                "value": "111402",
                "label": "Medium"
            },
            {
                "value": "111403",
                "label": "Heavy"
            },
            {
                "value": "111500",
                "label": "Single Rocket Launcher"
            },
            {
                "value": "111501",
                "label": "Light"
            },
            {
                "value": "111502",
                "label": "Medium"
            },
            {
                "value": "111503",
                "label": "Heavy"
            },
            {
                "value": "111600",
                "label": "Multiple Rocket Launcher"
            },
            {
                "value": "111601",
                "label": "Light"
            },
            {
                "value": "111602",
                "label": "Medium"
            },
            {
                "value": "111603",
                "label": "Heavy"
            },
            {
                "value": "111700",
                "label": "Antitank Rocket Launcher"
            },
            {
                "value": "111701",
                "label": "Light"
            },
            {
                "value": "111702",
                "label": "Medium"
            },
            {
                "value": "111703",
                "label": "Heavy"
            },
            {
                "value": "111800",
                "label": "Nonlethal Weapon"
            },
            {
                "value": "111900",
                "label": "Taser"
            },
            {
                "value": "112000",
                "label": "Water Cannon"
            },
            {
                "value": "120000",
                "label": "Vehicle",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "120100",
                "label": "Armored",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "120101",
                "label": "Armored Fighting Vehicle"
            },
            {
                "value": "120102",
                "label": "Armored Fighting Vehicle Command and Control"
            },
            {
                "value": "120103",
                "label": "Armored Personnel Carrier"
            },
            {
                "value": "120104",
                "label": "Armored Personnel Carrier Ambulance"
            },
            {
                "value": "120105",
                "label": "Armored Protected Vehicle"
            },
            {
                "value": "120108",
                "label": "Armored Personnel Carrier, Recovery"
            },
            {
                "value": "120109",
                "label": "Combat Service Support Vehicle"
            },
            {
                "value": "120111",
                "label": "Light Armor Reconnaissance"
            },
            {
                "value": "120200",
                "label": "Tank"
            },
            {
                "value": "120201",
                "label": "Light"
            },
            {
                "value": "120202",
                "label": "Medium"
            },
            {
                "value": "120203",
                "label": "Heavy"
            },
            {
                "value": "130000",
                "label": "Engineer Vehicle and Equipment"
            },
            {
                "value": "130100",
                "label": "Bridge"
            },
            {
                "value": "130300",
                "label": "Fixed Bridge"
            },
            {
                "value": "130400",
                "label": "Floating Bridge"
            },
            {
                "value": "130500",
                "label": "Folding Girder Bridge"
            },
            {
                "value": "130600",
                "label": "Hollow Deck Bridge"
            },
            {
                "value": "130700",
                "label": "Drill"
            },
            {
                "value": "130701",
                "label": "Drill Mounted on Utility Vehicle"
            },
            {
                "value": "130800",
                "label": "Earthmover"
            },
            {
                "value": "130801",
                "label": "Multifunctional Earthmover/Digger"
            },
            {
                "value": "130900",
                "label": "Mine Clearing Equipment"
            },
            {
                "value": "130902",
                "label": "Mine Clearing Equipment on Tank Chassis"
            },
            {
                "value": "130903",
                "label": "Assault Breacher Vehicle (ABV) with Combat Dozer Blade"
            },
            {
                "value": "130904",
                "label": "Medium Capability Equipment"
            },
            {
                "value": "130905",
                "label": "Heavy Capability Equipment"
            },
            {
                "value": "131000",
                "label": "Mine Laying Equipment"
            },
            {
                "value": "131001",
                "label": "Mine Laying Equipment on Utility Vehicle"
            },
            {
                "value": "131002",
                "label": "Armored Carrier with Volcano"
            },
            {
                "value": "131003",
                "label": "Truck Mounted with Volcano"
            },
            {
                "value": "131100",
                "label": "Dozer"
            },
            {
                "value": "131101",
                "label": "Dozer, Armored"
            },
            {
                "value": "131200",
                "label": "Armored Assault"
            },
            {
                "value": "131300",
                "label": "Armored Engineer Recon Vehicle (AERV)"
            },
            {
                "value": "131400",
                "label": "Backhoe"
            },
            {
                "value": "131500",
                "label": "Construction Vehicle"
            },
            {
                "value": "131600",
                "label": "Ferry Transporter"
            },
            {
                "value": "140000",
                "label": "Utility Vehicle",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "140100",
                "label": "Vehicle (Generic)"
            },
            {
                "value": "140200",
                "label": "Medical"
            },
            {
                "value": "140400",
                "label": "Mobile Emergency Physician"
            },
            {
                "value": "140500",
                "label": "Bus"
            },
            {
                "value": "140600",
                "label": "Semi-Trailer and Truck"
            },
            {
                "value": "140601",
                "label": "Light"
            },
            {
                "value": "140602",
                "label": "Medium"
            },
            {
                "value": "140603",
                "label": "Heavy"
            },
            {
                "value": "140700",
                "label": "Limited Cross Country Truck"
            },
            {
                "value": "140800",
                "label": "Cross Country Truck"
            },
            {
                "value": "140900",
                "label": "Petroleum, Oil and Lubricant"
            },
            {
                "value": "141000",
                "label": "Water"
            },
            {
                "value": "141100",
                "label": "Amphibious Utility Wheeled Vehicle"
            },
            {
                "value": "141200",
                "label": "Tow Truck"
            },
            {
                "value": "141201",
                "label": "Light"
            },
            {
                "value": "141202",
                "label": "Heavy"
            },
            {
                "value": "150000",
                "label": "Train",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "150100",
                "label": "Locomotive"
            },
            {
                "value": "160000",
                "label": "Civilian Vehicle",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "160100",
                "label": "Automobile"
            },
            {
                "value": "160200",
                "label": "Open-Bed Truck"
            },
            {
                "value": "160300",
                "label": "Multiple Passenger Vehicle"
            },
            {
                "value": "160400",
                "label": "Utility Vehicle"
            },
            {
                "value": "160500",
                "label": "Jeep Type Vehicle"
            },
            {
                "value": "160600",
                "label": "Tractor Trailer Truck with Box"
            },
            {
                "value": "160700",
                "label": "Tractor Trailer Truck with Flatbed Trailer"
            },
            {
                "value": "160800",
                "label": "Known Insurgent Vehicle"
            },
            {
                "value": "160900",
                "label": "Drug Vehicle"
            },
            {
                "value": "170000",
                "label": "Law Enforcement"
            },
            {
                "value": "170100",
                "label": "Bureau of Alcohol, Tobacco, Firearms and Explosives (ATF) (Department of Justice)"
            },
            {
                "value": "170200",
                "label": "Border Patrol"
            },
            {
                "value": "170300",
                "label": "Customs Service"
            },
            {
                "value": "170400",
                "label": "Drug Enforcement Administration (DEA)"
            },
            {
                "value": "170500",
                "label": "Department of Justice (DOJ)"
            },
            {
                "value": "170600",
                "label": "Federal Bureau of Investigation (FBI)"
            },
            {
                "value": "170700",
                "label": "Police"
            },
            {
                "value": "170800",
                "label": "United States Secret Service (USSS)"
            },
            {
                "value": "170900",
                "label": "Transportation Security Administration (TSA)"
            },
            {
                "value": "171000",
                "label": "Coast Guard"
            },
            {
                "value": "171100",
                "label": "US Marshals Service"
            },
            {
                "value": "180000",
                "label": "Pack Animals"
            },
            {
                "value": "190000",
                "label": "Missile Support"
            },
            {
                "value": "190100",
                "label": "Transloader"
            },
            {
                "value": "190200",
                "label": "Transporter"
            },
            {
                "value": "190300",
                "label": "Crane/Loading Device"
            },
            {
                "value": "190400",
                "label": "Propellant Transporter"
            },
            {
                "value": "190500",
                "label": "Warhead Transporter"
            },
            {
                "value": "200000",
                "label": "Other Equipment",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "200100",
                "label": "Antennae"
            },
            {
                "value": "200200",
                "label": "Bomb"
            },
            {
                "value": "200300",
                "label": "Booby Trap"
            },
            {
                "value": "200400",
                "label": "CBRN Equipment"
            },
            {
                "value": "200500",
                "label": "Computer System"
            },
            {
                "value": "200600",
                "label": "Command Launch Equipment (CLE)"
            },
            {
                "value": "200700",
                "label": "Generator Set"
            },
            {
                "value": "200800",
                "label": "Ground-based Midcourse Defense (GMD) Fire Control (GFC) Center"
            },
            {
                "value": "200900",
                "label": "In-Flight Interceptor Communications System (IFICS) Data Terminal (IDT)"
            },
            {
                "value": "201000",
                "label": "Directed Energy"
            },
            {
                "value": "201100",
                "label": "Military Information Support Operations (MISO)"
            },
            {
                "value": "201200",
                "label": "Sustainment Shipments"
            },
            {
                "value": "201300",
                "label": "Tent",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "201301",
                "label": "Civilian"
            },
            {
                "value": "201302",
                "label": "Military"
            },
            {
                "value": "201400",
                "label": "Unit Deployment Shipments"
            },
            {
                "value": "201500",
                "label": "Emergency Medical Operation"
            },
            {
                "value": "210000",
                "label": "Land Mines",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "210100",
                "label": "Land Mine"
            },
            {
                "value": "210200",
                "label": "Antipersonnel Land mine (APL)"
            },
            {
                "value": "210300",
                "label": "Antitank Mine"
            },
            {
                "value": "210400",
                "label": "Improvised Explosives Device (IED)"
            },
            {
                "value": "210500",
                "label": "Less Than Lethal"
            },
            {
                "value": "220000",
                "label": "Sensors",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "220100",
                "label": "Sensor"
            },
            {
                "value": "220200",
                "label": "Sensor Emplaced"
            },
            {
                "value": "220300",
                "label": "Radar"
            },
            {
                "value": "230000",
                "label": "Emergency Operation"
            },
            {
                "value": "230200",
                "label": "Fire Fighting/Fire Protection"
            },
            {
                "value": "240000",
                "label": "Manual Track"
            },
            {
                "value": "250000",
                "label": "Rotary Wing"
            }
        ],
        "modifier1": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "107",
                "label": "Armored",
                "subtext": "Capability"
            },
            {
                "value": "106",
                "label": "Attack or Attack/Strike",
                "subtext": "Capability"
            },
            {
                "value": "108",
                "label": "Ballistic Missile/Ballistic Missile Defense Shooter",
                "subtext": "Capability"
            },
            {
                "value": "109",
                "label": "Bridge/Bridging",
                "subtext": "Capability"
            },
            {
                "value": "110",
                "label": "Cargo",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Close Protection",
                "subtext": "Capability"
            },
            {
                "value": "121",
                "label": "Combat",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Command and Control",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Command Post Node",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Crowd and Riot Control",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "164",
                "label": "Directed Energy",
                "subtext": "Capability"
            },
            {
                "value": "166",
                "label": "Electromagnetic",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Explosive Ordnance Disposal",
                "subtext": "Capability"
            },
            {
                "value": "133",
                "label": "Guided Missile",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Intelligence Surveillance Reconnaissance",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Joint Network Node",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "126",
                "label": "Maintenance",
                "subtext": "Capability"
            },
            {
                "value": "127",
                "label": "Medevac/Medic/Medical",
                "subtext": "Capability"
            },
            {
                "value": "113",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "12",
                "label": "Multi-purpose Blade",
                "subtext": "Capability"
            },
            {
                "value": "134",
                "label": "Other Guided Missile",
                "subtext": "Capability"
            },
            {
                "value": "135",
                "label": "Petroleum/Petroleum Oil and Lubricants",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Retransmission Site",
                "subtext": "Capability"
            },
            {
                "value": "128",
                "label": "Search and Rescue",
                "subtext": "Capability"
            },
            {
                "value": "129",
                "label": "Security",
                "subtext": "Capability"
            },
            {
                "value": "130",
                "label": "Sniper",
                "subtext": "Capability"
            },
            {
                "value": "131",
                "label": "Special Operations Forces",
                "subtext": "Capability"
            },
            {
                "value": "132",
                "label": "Special Weapons and Tactics (SWAT)",
                "subtext": "Capability"
            },
            {
                "value": "13",
                "label": "Tank-width Mine Plow",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Utility",
                "subtext": "Capability"
            },
            {
                "value": "136",
                "label": "Water",
                "subtext": "Capability"
            },
            {
                "value": "137",
                "label": "Weapon or Weapons",
                "subtext": "Capability"
            },
            {
                "value": "139",
                "label": "Biological",
                "subtext": "CBRN"
            },
            {
                "value": "138",
                "label": "Chemical",
                "subtext": "CBRN"
            },
            {
                "value": "142",
                "label": "Decontamination",
                "subtext": "CBRN"
            },
            {
                "value": "141",
                "label": "Nuclear",
                "subtext": "CBRN"
            },
            {
                "value": "140",
                "label": "Radiological",
                "subtext": "CBRN"
            },
            {
                "value": "145",
                "label": "Accident",
                "subtext": "Composite Loss or Incident Qualifier"
            },
            {
                "value": "146",
                "label": "Assassination",
                "subtext": "Crime"
            },
            {
                "value": "147",
                "label": "Execution",
                "subtext": "Crime"
            },
            {
                "value": "165",
                "label": "Hijacker",
                "subtext": "Crime"
            },
            {
                "value": "148",
                "label": "Kidnapping",
                "subtext": "Crime"
            },
            {
                "value": "149",
                "label": "Piracy",
                "subtext": "Crime"
            },
            {
                "value": "150",
                "label": "Rape",
                "subtext": "Crime"
            },
            {
                "value": "151",
                "label": "Antisubmarine Warfare",
                "subtext": "Mission Area"
            },
            {
                "value": "152",
                "label": "Escort",
                "subtext": "Mission Area"
            },
            {
                "value": "153",
                "label": "Mine Countermeasures",
                "subtext": "Mission Area"
            },
            {
                "value": "154",
                "label": "Mine Warfare",
                "subtext": "Mission Area",
                "remarks": "APP-06 uses 'MW'"
            },
            {
                "value": "155",
                "label": "Surface Warfare",
                "subtext": "Mission area"
            },
            {
                "value": "102",
                "label": "Fixed Wing",
                "subtext": "Mobility",
                "remarks": "Not used by USAF"
            },
            {
                "value": "101",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tilt-Rotor",
                "subtext": "Mobility"
            },
            {
                "value": "100",
                "label": "Unmanned Aircraft (UA)/ Unmanned Aerial Vehicle (UAV)/ Unmanned Aircraft System (UAS)/ Remote Piloted Vehicle (RPV)",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "VSTOL/VTOL or Helicopter Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "143",
                "label": "Civilian",
                "subtext": "Organization"
            },
            {
                "value": "144",
                "label": "Government Organization / Government Organization Member",
                "subtext": "Organization"
            },
            {
                "value": "01",
                "label": "Biological",
                "subtext": "Sensor Type"
            },
            {
                "value": "03",
                "label": "Early Warning Radar",
                "subtext": "Sensor Type"
            },
            {
                "value": "04",
                "label": "Intrusion",
                "subtext": "Sensor Type"
            },
            {
                "value": "07",
                "label": "Upgraded Early Warning Radar",
                "subtext": "Sensor Type"
            },
            {
                "value": "163",
                "label": "Battalion",
                "subtext": "Support Level"
            },
            {
                "value": "119",
                "label": "Brigade",
                "subtext": "Support Level"
            },
            {
                "value": "156",
                "label": "Command",
                "subtext": "Support Level"
            },
            {
                "value": "157",
                "label": "Company",
                "subtext": "Support Level"
            },
            {
                "value": "158",
                "label": "Platoon/Detachment",
                "subtext": "Support Level"
            },
            {
                "value": "159",
                "label": "Regiment Group",
                "subtext": "Support Level"
            },
            {
                "value": "160",
                "label": "Section",
                "subtext": "Support Level"
            },
            {
                "value": "161",
                "label": "Squad",
                "subtext": "Support Level"
            },
            {
                "value": "162",
                "label": "Team/Crew",
                "subtext": "Support Level"
            }
        ],
        "modifier2": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "110",
                "label": "Autonomous Control",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Close Range",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Expendable",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "121",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Light and Medium",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Long Range",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Medical Bed",
                "subtext": "Capability"
            },
            {
                "value": "119",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Medium Range",
                "subtext": "Capability"
            },
            {
                "value": "113",
                "label": "Mountain",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Multifunctional",
                "subtext": "Capability"
            },
            {
                "value": "102",
                "label": "Railroad/Railway",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Remotely Piloted",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Security Force Assistance",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Short Range",
                "subtext": "Capability"
            },
            {
                "value": "06",
                "label": "Tractor Trailer",
                "subtext": "Capability"
            },
            {
                "value": "100",
                "label": "Airborne",
                "subtext": "Mobility"
            },
            {
                "value": "101",
                "label": "Bicycle Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "107",
                "label": "Fixed Wing",
                "subtext": "Mobility"
            },
            {
                "value": "109",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "108",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Ski",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tracked",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "Wheeled (Limited Cross Country)",
                "subtext": "Mobility"
            },
            {
                "value": "106",
                "label": "Wheeled X (Cross Country)",
                "subtext": "Mobility"
            }
        ]
    },
    {
        "value": "20",
        "label": "Land installations",
        "mainIcons": [
            {
                "value": "000000",
                "label": "Unspecified"
            },
            {
                "value": "110000",
                "label": "Military/Civilian",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "110100",
                "label": "Aircraft Production/Assembly"
            },
            {
                "value": "110200",
                "label": "Ammunition and Explosives Production"
            },
            {
                "value": "110300",
                "label": "Ammunition Cache"
            },
            {
                "value": "110400",
                "label": "Armament Production"
            },
            {
                "value": "110500",
                "label": "Black List Location"
            },
            {
                "value": "110600",
                "label": "Chemical, Biological, Radiological and Nuclear (CBRN)"
            },
            {
                "value": "110700",
                "label": "Engineering Equipment Production"
            },
            {
                "value": "110701",
                "label": "Bridge"
            },
            {
                "value": "110800",
                "label": "Equipment Manufacture"
            },
            {
                "value": "110900",
                "label": "Government Leadership"
            },
            {
                "value": "111000",
                "label": "Gray List Location"
            },
            {
                "value": "111100",
                "label": "Mass Grave Site"
            },
            {
                "value": "111200",
                "label": "Materiel"
            },
            {
                "value": "111300",
                "label": "Mine"
            },
            {
                "value": "111400",
                "label": "Missile and Space System Production"
            },
            {
                "value": "111500",
                "label": "Nuclear (Non CBRN Defense)"
            },
            {
                "value": "111600",
                "label": "Printed Media"
            },
            {
                "value": "111700",
                "label": "Safe House"
            },
            {
                "value": "111800",
                "label": "White List Location"
            },
            {
                "value": "111900",
                "label": "Tented Camp"
            },
            {
                "value": "111901",
                "label": "Displaced Persons/ Refugee/Evacuees Camp"
            },
            {
                "value": "111902",
                "label": "Training Camp"
            },
            {
                "value": "112000",
                "label": "Warehouse/Storage Facility"
            },
            {
                "value": "112001",
                "label": "Grenade"
            },
            {
                "value": "112100",
                "label": "Law Enforcement"
            },
            {
                "value": "112101",
                "label": "Bureau of Alcohol, Tobacco, Firearms and Explosives (ATF) (Department of Justice)"
            },
            {
                "value": "112102",
                "label": "Border Patrol"
            },
            {
                "value": "112103",
                "label": "Customs Service"
            },
            {
                "value": "112104",
                "label": "Drug Enforcement Administration (DEA)"
            },
            {
                "value": "112105",
                "label": "Department of Justice (DOJ)"
            },
            {
                "value": "112106",
                "label": "Federal Bureau of Investigation (FBI)"
            },
            {
                "value": "112107",
                "label": "Police"
            },
            {
                "value": "112108",
                "label": "Prison"
            },
            {
                "value": "112109",
                "label": "United States Secret Service (USSS)"
            },
            {
                "value": "112110",
                "label": "Transportation Security Administration (TSA)"
            },
            {
                "value": "112111",
                "label": "Coast Guard"
            },
            {
                "value": "112112",
                "label": "US Marshals Service"
            },
            {
                "value": "112200",
                "label": "Emergency Operation"
            },
            {
                "value": "112201",
                "label": "Fire Station"
            },
            {
                "value": "112202",
                "label": "Emergency Medical Operation"
            },
            {
                "value": "112300",
                "label": "Home/House"
            },
            {
                "value": "120000",
                "label": "Infrastructure",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "120100",
                "label": "Agriculture and Food"
            },
            {
                "value": "120101",
                "label": "Agriculture Laboratory"
            },
            {
                "value": "120102",
                "label": "Animal Feedlot"
            },
            {
                "value": "120103",
                "label": "Commercial Food Distribution Center"
            },
            {
                "value": "120104",
                "label": "Farm/Ranch"
            },
            {
                "value": "120105",
                "label": "Food Distribution"
            },
            {
                "value": "120106",
                "label": "Food Production Center"
            },
            {
                "value": "120107",
                "label": "Food Retail"
            },
            {
                "value": "120108",
                "label": "Grain Storage"
            },
            {
                "value": "120200",
                "label": "Banking Finance and Insurance"
            },
            {
                "value": "120201",
                "label": "ATM"
            },
            {
                "value": "120202",
                "label": "Bank"
            },
            {
                "value": "120203",
                "label": "Bullion Storage"
            },
            {
                "value": "120204",
                "label": "Economic Infrastructure Asset"
            },
            {
                "value": "120205",
                "label": "Federal Reserve Bank"
            },
            {
                "value": "120206",
                "label": "Financial Exchange"
            },
            {
                "value": "120207",
                "label": "Financial Services, Other"
            },
            {
                "value": "120300",
                "label": "Commercial"
            },
            {
                "value": "120301",
                "label": "Chemical Plant"
            },
            {
                "value": "120302",
                "label": "Firearms Manufacturer"
            },
            {
                "value": "120303",
                "label": "Firearms Retailer"
            },
            {
                "value": "120304",
                "label": "Hazardous Material Production"
            },
            {
                "value": "120305",
                "label": "Hazardous Material Storage"
            },
            {
                "value": "120306",
                "label": "Industrial Site"
            },
            {
                "value": "120307",
                "label": "Landfill"
            },
            {
                "value": "120308",
                "label": "Pharmaceutical Manufacturer"
            },
            {
                "value": "120309",
                "label": "Contaminated Hazardous Waste Site"
            },
            {
                "value": "120310",
                "label": "Toxic Release Inventory"
            },
            {
                "value": "120400",
                "label": "Educational Facilities"
            },
            {
                "value": "120401",
                "label": "College/University"
            },
            {
                "value": "120402",
                "label": "School"
            },
            {
                "value": "120500",
                "label": "Energy Facility"
            },
            {
                "value": "120501",
                "label": "Electric Power"
            },
            {
                "value": "120502",
                "label": "Generation Station"
            },
            {
                "value": "120503",
                "label": "Natural Gas Facility"
            },
            {
                "value": "120505",
                "label": "Petroleum/Gas/Oil"
            },
            {
                "value": "120506",
                "label": "Propane Facility"
            },
            {
                "value": "120600",
                "label": "Government Site"
            },
            {
                "value": "120700",
                "label": "Medical",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "120701",
                "label": "Medical"
            },
            {
                "value": "120702",
                "label": "Medical Treatment Facility (Hospital)"
            },
            {
                "value": "120800",
                "label": "Military"
            },
            {
                "value": "120801",
                "label": "Military Armory"
            },
            {
                "value": "120802",
                "label": "Military Base"
            },
            {
                "value": "120803",
                "label": "Airport/Air Base"
            },
            {
                "value": "120900",
                "label": "Postal Services"
            },
            {
                "value": "120901",
                "label": "Postal Distribution Center"
            },
            {
                "value": "120902",
                "label": "Post Office"
            },
            {
                "value": "121000",
                "label": "Public Venues"
            },
            {
                "value": "121001",
                "label": "Enclosed Facility (Public Venue)"
            },
            {
                "value": "121002",
                "label": "Open Facility (Public Venue)"
            },
            {
                "value": "121003",
                "label": "Recreational Area"
            },
            {
                "value": "121004",
                "label": "Religious Institution"
            },
            {
                "value": "121100",
                "label": "Special Needs"
            },
            {
                "value": "121101",
                "label": "Adult Day Care"
            },
            {
                "value": "121102",
                "label": "Child Day Care"
            },
            {
                "value": "121103",
                "label": "Elder Care"
            },
            {
                "value": "121200",
                "label": "Telecommunications"
            },
            {
                "value": "121201",
                "label": "Broadcast Transmitter Antennae"
            },
            {
                "value": "121202",
                "label": "Telecommunications"
            },
            {
                "value": "121203",
                "label": "Telecommunications Tower"
            },
            {
                "value": "121300",
                "label": "Transportation"
            },
            {
                "value": "121301",
                "label": "Aerial Port of Debarkation/Aerial Port of Embarkation"
            },
            {
                "value": "121302",
                "label": "Air Traffic Control Facility"
            },
            {
                "value": "121303",
                "label": "Bus Station"
            },
            {
                "value": "121304",
                "label": "Ferry Terminal"
            },
            {
                "value": "121305",
                "label": "Helicopter Landing Site"
            },
            {
                "value": "121306",
                "label": "Maintenance Facility"
            },
            {
                "value": "121307",
                "label": "Railhead/Railroad Station"
            },
            {
                "value": "121308",
                "label": "Rest Stop"
            },
            {
                "value": "121309",
                "label": "Sea Port/Naval Base"
            },
            {
                "value": "121310",
                "label": "Ship Yard"
            },
            {
                "value": "121311",
                "label": "Toll Facility"
            },
            {
                "value": "121312",
                "label": "Traffic Inspection Facility"
            },
            {
                "value": "121313",
                "label": "Tunnel"
            },
            {
                "value": "121400",
                "label": "Water Supply",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "121401",
                "label": "Control Valve"
            },
            {
                "value": "121402",
                "label": "Dam"
            },
            {
                "value": "121403",
                "label": "Discharge Outfall"
            },
            {
                "value": "121404",
                "label": "Ground Water Well"
            },
            {
                "value": "121405",
                "label": "Pumping Station"
            },
            {
                "value": "121406",
                "label": "Reservoir"
            },
            {
                "value": "121407",
                "label": "Storage Tower"
            },
            {
                "value": "121408",
                "label": "Surface Water Intake"
            },
            {
                "value": "121409",
                "label": "Wastewater Treatment Facility"
            },
            {
                "value": "121410",
                "label": "Water"
            },
            {
                "value": "121411",
                "label": "Water Treatment"
            }
        ],
        "modifier1": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "107",
                "label": "Armored",
                "subtext": "Capability"
            },
            {
                "value": "106",
                "label": "Attack or Attack/Strike",
                "subtext": "Capability"
            },
            {
                "value": "108",
                "label": "Ballistic Missile/Ballistic Missile Defense Shooter",
                "subtext": "Capability"
            },
            {
                "value": "109",
                "label": "Bridge/Bridging",
                "subtext": "Capability"
            },
            {
                "value": "110",
                "label": "Cargo",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Close Protection",
                "subtext": "Capability"
            },
            {
                "value": "121",
                "label": "Combat",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Command and Control",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Command Post Node",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Crowd and Riot Control",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "164",
                "label": "Directed Energy",
                "subtext": "Capability"
            },
            {
                "value": "166",
                "label": "Electromagnetic",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Explosive Ordnance Disposal",
                "subtext": "Capability"
            },
            {
                "value": "133",
                "label": "Guided Missile",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Intelligence Surveillance Reconnaissance",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Joint Network Node",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "126",
                "label": "Maintenance",
                "subtext": "Capability"
            },
            {
                "value": "127",
                "label": "Medevac/Medic/Medical",
                "subtext": "Capability"
            },
            {
                "value": "113",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "134",
                "label": "Other Guided Missile",
                "subtext": "Capability"
            },
            {
                "value": "135",
                "label": "Petroleum/Petroleum Oil and Lubricants",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Retransmission Site",
                "subtext": "Capability"
            },
            {
                "value": "128",
                "label": "Search and Rescue",
                "subtext": "Capability"
            },
            {
                "value": "129",
                "label": "Security",
                "subtext": "Capability"
            },
            {
                "value": "130",
                "label": "Sniper",
                "subtext": "Capability"
            },
            {
                "value": "131",
                "label": "Special Operations Forces",
                "subtext": "Capability"
            },
            {
                "value": "132",
                "label": "Special Weapons and Tactics (SWAT)",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Utility",
                "subtext": "Capability"
            },
            {
                "value": "136",
                "label": "Water",
                "subtext": "Capability"
            },
            {
                "value": "137",
                "label": "Weapon or Weapons",
                "subtext": "Capability"
            },
            {
                "value": "139",
                "label": "Biological",
                "subtext": "CBRN"
            },
            {
                "value": "138",
                "label": "Chemical",
                "subtext": "CBRN"
            },
            {
                "value": "142",
                "label": "Decontamination",
                "subtext": "CBRN"
            },
            {
                "value": "141",
                "label": "Nuclear",
                "subtext": "CBRN"
            },
            {
                "value": "140",
                "label": "Radiological",
                "subtext": "CBRN"
            },
            {
                "value": "01",
                "label": "Biological",
                "subtext": "CBRN Type"
            },
            {
                "value": "145",
                "label": "Accident",
                "subtext": "Composite Loss or Incident Qualifier"
            },
            {
                "value": "146",
                "label": "Assassination",
                "subtext": "Crime"
            },
            {
                "value": "147",
                "label": "Execution",
                "subtext": "Crime"
            },
            {
                "value": "165",
                "label": "Hijacker",
                "subtext": "Crime"
            },
            {
                "value": "148",
                "label": "Kidnapping",
                "subtext": "Crime"
            },
            {
                "value": "149",
                "label": "Piracy",
                "subtext": "Crime"
            },
            {
                "value": "150",
                "label": "Rape",
                "subtext": "Crime"
            },
            {
                "value": "06",
                "label": "Coal",
                "subtext": "Electric Power Type",
                "remarks": "Used with Electric Power only"
            },
            {
                "value": "07",
                "label": "Geothermal",
                "subtext": "Electric Power Type",
                "remarks": "Used with Electric Power only"
            },
            {
                "value": "08",
                "label": "Hydroelectric",
                "subtext": "Electric Power Type",
                "remarks": "Used with Electric Power only"
            },
            {
                "value": "09",
                "label": "Natural Gas",
                "subtext": "Electric Power Type",
                "remarks": "Used with Electric Power only"
            },
            {
                "value": "151",
                "label": "Antisubmarine Warfare",
                "subtext": "Mission Area"
            },
            {
                "value": "152",
                "label": "Escort",
                "subtext": "Mission Area"
            },
            {
                "value": "153",
                "label": "Mine Countermeasures",
                "subtext": "Mission Area"
            },
            {
                "value": "154",
                "label": "Mine Warfare",
                "subtext": "Mission Area",
                "remarks": "APP-06 uses 'MW'"
            },
            {
                "value": "155",
                "label": "Surface Warfare",
                "subtext": "Mission area"
            },
            {
                "value": "102",
                "label": "Fixed Wing",
                "subtext": "Mobility",
                "remarks": "Not used by USAF"
            },
            {
                "value": "101",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tilt-Rotor",
                "subtext": "Mobility"
            },
            {
                "value": "100",
                "label": "Unmanned Aircraft (UA)/ Unmanned Aerial Vehicle (UAV)/ Unmanned Aircraft System (UAS)/ Remote Piloted Vehicle (RPV)",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "VSTOL/VTOL or Helicopter Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "143",
                "label": "Civilian",
                "subtext": "Organization"
            },
            {
                "value": "144",
                "label": "Government Organization / Government Organization Member",
                "subtext": "Organization"
            },
            {
                "value": "163",
                "label": "Battalion",
                "subtext": "Support Level"
            },
            {
                "value": "119",
                "label": "Brigade",
                "subtext": "Support Level"
            },
            {
                "value": "156",
                "label": "Command",
                "subtext": "Support Level"
            },
            {
                "value": "157",
                "label": "Company",
                "subtext": "Support Level"
            },
            {
                "value": "158",
                "label": "Platoon/Detachment",
                "subtext": "Support Level"
            },
            {
                "value": "159",
                "label": "Regiment Group",
                "subtext": "Support Level"
            },
            {
                "value": "160",
                "label": "Section",
                "subtext": "Support Level"
            },
            {
                "value": "161",
                "label": "Squad",
                "subtext": "Support Level"
            },
            {
                "value": "162",
                "label": "Team/Crew",
                "subtext": "Support Level"
            },
            {
                "value": "12",
                "label": "Civilian Telephone",
                "subtext": "Telecommunication Type"
            },
            {
                "value": "13",
                "label": "Civilian Television",
                "subtext": "Telecommunication Type"
            }
        ],
        "modifier2": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "05",
                "label": "Atomic Energy Reactor",
                "subtext": "Capability"
            },
            {
                "value": "110",
                "label": "Autonomous Control",
                "subtext": "Capability"
            },
            {
                "value": "01",
                "label": "Biological Warfare Production",
                "subtext": "Capability"
            },
            {
                "value": "02",
                "label": "Chemical Warfare Production",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Close Range",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Expendable",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "121",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Light and Medium",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Long Range",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Medical Bed",
                "subtext": "Capability"
            },
            {
                "value": "119",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Medium Range",
                "subtext": "Capability"
            },
            {
                "value": "113",
                "label": "Mountain",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Multifunctional",
                "subtext": "Capability"
            },
            {
                "value": "06",
                "label": "Nuclear Material Production",
                "subtext": "Capability"
            },
            {
                "value": "07",
                "label": "Nuclear Material Storage",
                "subtext": "Capability"
            },
            {
                "value": "03",
                "label": "Nuclear Warfare Production",
                "subtext": "Capability"
            },
            {
                "value": "04",
                "label": "Radiological Warfare Production",
                "subtext": "Capability"
            },
            {
                "value": "102",
                "label": "Railroad/Railway",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Remotely Piloted",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Security Force Assistance",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Short Range",
                "subtext": "Capability"
            },
            {
                "value": "10",
                "label": "Transportation",
                "subtext": "Capability"
            },
            {
                "value": "08",
                "label": "Weapons Grade Production",
                "subtext": "Capability"
            },
            {
                "value": "100",
                "label": "Airborne",
                "subtext": "Mobility"
            },
            {
                "value": "101",
                "label": "Bicycle Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "107",
                "label": "Fixed Wing",
                "subtext": "Mobility"
            },
            {
                "value": "109",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "108",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Ski",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tracked",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "Wheeled (Limited Cross Country)",
                "subtext": "Mobility"
            },
            {
                "value": "106",
                "label": "Wheeled X (Cross Country)",
                "subtext": "Mobility"
            }
        ]
    },
    {
        "value": "25",
        "label": "Control measure",
        "mainIcons": [
            {
                "value": "000000",
                "label": "Unspecified"
            },
            {
                "value": "130100",
                "label": "Action Point (General)"
            },
            {
                "value": "130200",
                "label": "Amnesty Point"
            },
            {
                "value": "130300",
                "label": "Checkpoint"
            },
            {
                "value": "130400",
                "label": "Center of Main Effort"
            },
            {
                "value": "130500",
                "label": "Contact Point"
            },
            {
                "value": "130600",
                "label": "Coordinating Point"
            },
            {
                "value": "130700",
                "label": "Decision Point"
            },
            {
                "value": "130800",
                "label": "Distress Call"
            },
            {
                "value": "130900",
                "label": "Entry Control Point"
            },
            {
                "value": "131001",
                "label": "Sonobuoy"
            },
            {
                "value": "131002",
                "label": "Weapon"
            },
            {
                "value": "131003",
                "label": "Normal"
            },
            {
                "value": "131100",
                "label": "Linkup Point"
            },
            {
                "value": "131200",
                "label": "Passage Point"
            },
            {
                "value": "131300",
                "label": "Point of Interest"
            },
            {
                "value": "131301",
                "label": "Launch Event"
            },
            {
                "value": "131400",
                "label": "Rally Point"
            },
            {
                "value": "131500",
                "label": "Release Point"
            },
            {
                "value": "131600",
                "label": "Start Point"
            },
            {
                "value": "131700",
                "label": "Special Point"
            },
            {
                "value": "131800",
                "label": "Waypoint"
            },
            {
                "value": "131900",
                "label": "Airfield"
            },
            {
                "value": "132000",
                "label": "Target Handover"
            },
            {
                "value": "132100",
                "label": "Key Terrain"
            },
            {
                "value": "132200",
                "label": "Control Point"
            },
            {
                "value": "132300",
                "label": "Vital Ground"
            },
            {
                "value": "160100",
                "label": "Observation Post/Outpost (unspecified)"
            },
            {
                "value": "160201",
                "label": "Reconnaissance Outpost"
            },
            {
                "value": "160202",
                "label": "Forward Observer/Spotter Outpost/Position"
            },
            {
                "value": "160203",
                "label": "CBRN Observation Outpost"
            },
            {
                "value": "160204",
                "label": "Sensor Outpost /Listening Post"
            },
            {
                "value": "160205",
                "label": "Combat Outpost"
            },
            {
                "value": "160300",
                "label": "Target Reference Point"
            },
            {
                "value": "160400",
                "label": "Point of Departure"
            },
            {
                "value": "180100",
                "label": "Air Control Point"
            },
            {
                "value": "180200",
                "label": "Communications Checkpoint"
            },
            {
                "value": "180300",
                "label": "Isolated Personnel Recovery Point"
            },
            {
                "value": "180400",
                "label": "Pop-up Point"
            },
            {
                "value": "180500",
                "label": "Air Control Rendezvous"
            },
            {
                "value": "180600",
                "label": "Tactical Air Navigation (TACAN)"
            },
            {
                "value": "180700",
                "label": "Combat Air Patrol (CAP)Station"
            },
            {
                "value": "180800",
                "label": "Airborne Early Warning (AEW) Station"
            },
            {
                "value": "180900",
                "label": "ASW (Helo and F/W) Station"
            },
            {
                "value": "181000",
                "label": "Strike Initial Point"
            },
            {
                "value": "181100",
                "label": "Replenishment Station"
            },
            {
                "value": "181200",
                "label": "Tanking"
            },
            {
                "value": "181300",
                "label": "Antisubmarine Warfare, Rotary Wing"
            },
            {
                "value": "181400",
                "label": "Surface Combat Air Patrol (SUCAP) - Fixed Wing"
            },
            {
                "value": "181500",
                "label": "SUCAP - Rotary Wing"
            },
            {
                "value": "181600",
                "label": "MIW - Fixed Wing"
            },
            {
                "value": "181700",
                "label": "MIW - Rotary Wing"
            },
            {
                "value": "181800",
                "label": "Tomcat"
            },
            {
                "value": "181900",
                "label": "Rescue"
            },
            {
                "value": "182000",
                "label": "Unmanned Aerial System (UAS/UA)"
            },
            {
                "value": "182100",
                "label": "Vertical Takeoff and Landing (VTOL) Tactical Unmanned Aircraft (VTUA)"
            },
            {
                "value": "182200",
                "label": "Orbit"
            },
            {
                "value": "182300",
                "label": "Orbit - Figure Eight"
            },
            {
                "value": "182400",
                "label": "Orbit - Race Track"
            },
            {
                "value": "182500",
                "label": "Orbit - Random Closed"
            },
            {
                "value": "182600",
                "label": "Isolated Personnel Location"
            },
            {
                "value": "210100",
                "label": "Plan Ship"
            },
            {
                "value": "210200",
                "label": "Aim Point"
            },
            {
                "value": "210300",
                "label": "Defended Asset"
            },
            {
                "value": "210400",
                "label": "Drop Point"
            },
            {
                "value": "210500",
                "label": "Entry Point"
            },
            {
                "value": "210600",
                "label": "Air Detonation"
            },
            {
                "value": "210700",
                "label": "Ground Zero"
            },
            {
                "value": "210800",
                "label": "Impact Point"
            },
            {
                "value": "210900",
                "label": "Predicted Impact Point"
            },
            {
                "value": "211000",
                "label": "Launched Torpedo"
            },
            {
                "value": "211100",
                "label": "Missile Detection Point"
            },
            {
                "value": "211200",
                "label": "Acoustic Countermeasure (Decoy)"
            },
            {
                "value": "211300",
                "label": "Electronic Countermeasures (ECM) Decoy"
            },
            {
                "value": "211400",
                "label": "Brief Contact"
            },
            {
                "value": "211500",
                "label": "Datum Lost Contact"
            },
            {
                "value": "211600",
                "label": "BT Buoy Drop"
            },
            {
                "value": "211700",
                "label": "Reported Bottomed Sub"
            },
            {
                "value": "211800",
                "label": "Moving Haven"
            },
            {
                "value": "211900",
                "label": "Screen Center"
            },
            {
                "value": "212000",
                "label": "Lost Contact"
            },
            {
                "value": "212100",
                "label": "Sinker"
            },
            {
                "value": "212200",
                "label": "Trial Track"
            },
            {
                "value": "212300",
                "label": "Acoustic Fix"
            },
            {
                "value": "212400",
                "label": "Electromagnetic Fix"
            },
            {
                "value": "212500",
                "label": "Electromagnetic - Magnetic Anomaly Detection (MAD)"
            },
            {
                "value": "212600",
                "label": "Optical Fix"
            },
            {
                "value": "212700",
                "label": "Formation"
            },
            {
                "value": "212800",
                "label": "Harbor"
            },
            {
                "value": "212900",
                "label": "Harbor Entrance Point",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "212901",
                "label": "A"
            },
            {
                "value": "212902",
                "label": "Q"
            },
            {
                "value": "212903",
                "label": "X"
            },
            {
                "value": "212904",
                "label": "Y"
            },
            {
                "value": "213000",
                "label": "Dip Position"
            },
            {
                "value": "213100",
                "label": "Search"
            },
            {
                "value": "213200",
                "label": "Search Area"
            },
            {
                "value": "213300",
                "label": "Search Center"
            },
            {
                "value": "213400",
                "label": "Navigational Reference Point"
            },
            {
                "value": "213500",
                "label": "Sonobuoy"
            },
            {
                "value": "213501",
                "label": "Ambient Noise"
            },
            {
                "value": "213502",
                "label": "Air Transportable Communication (ATAC)"
            },
            {
                "value": "213503",
                "label": "Barra"
            },
            {
                "value": "213504",
                "label": "Bathythermograph Transmitting"
            },
            {
                "value": "213505",
                "label": "Command Active Multi-Beam Sonobuoy (CAMBS)"
            },
            {
                "value": "213506",
                "label": "Command Active Sonobuoy Directional Command Active Sonobuoy System (CASS)"
            },
            {
                "value": "213507",
                "label": "Directional Frequency Analysis and Recording (DIFAR)"
            },
            {
                "value": "213508",
                "label": "Directional Command Active Sonobuoy System (DICASS)"
            },
            {
                "value": "213509",
                "label": "Expendable Reliable Acoustic Path Sonobuoy (ERAPS)"
            },
            {
                "value": "213510",
                "label": "Expired"
            },
            {
                "value": "213511",
                "label": "Kingpin"
            },
            {
                "value": "213512",
                "label": "Low Frequency Analysis and Recording (LOFAR)"
            },
            {
                "value": "213513",
                "label": "Pattern Center"
            },
            {
                "value": "213514",
                "label": "Range Only"
            },
            {
                "value": "213515",
                "label": "Vertical Line Array Directional Frequency Analysis and Recording (DIFAR)"
            },
            {
                "value": "213600",
                "label": "Reference Point"
            },
            {
                "value": "213700",
                "label": "Special Point"
            },
            {
                "value": "213800",
                "label": "Navigational Reference Point"
            },
            {
                "value": "213900",
                "label": "Data Link Reference Point"
            },
            {
                "value": "214100",
                "label": "Vital Area Center"
            },
            {
                "value": "214200",
                "label": "Corridor Tab Point"
            },
            {
                "value": "214300",
                "label": "Enemy Point"
            },
            {
                "value": "214400",
                "label": "Marshall Point"
            },
            {
                "value": "214500",
                "label": "Position and Intended Movement (PIM)"
            },
            {
                "value": "214600",
                "label": "Pre-Landfall Waypoint"
            },
            {
                "value": "214700",
                "label": "Estimated Position (EP)"
            },
            {
                "value": "214800",
                "label": "Waypoint"
            },
            {
                "value": "214900",
                "label": "General Sea Subsurface Station"
            },
            {
                "value": "215000",
                "label": "Submarine Sea Subsurface Station"
            },
            {
                "value": "215100",
                "label": "Submarine Antisubmarine Warfare Sea Subsurface Station"
            },
            {
                "value": "215200",
                "label": "Unmanned Underwater Vehicle Sea Subsurface Station"
            },
            {
                "value": "215300",
                "label": "Antisubmarine Warfare (ASW) Unmanned Underwater Vehicle Sea Subsurface Station"
            },
            {
                "value": "215400",
                "label": "Mine Warfare Unmanned Underwater Vehicle Sea Subsurface Station"
            },
            {
                "value": "215500",
                "label": "Sea Surface Warfare Unmanned Underwater Vehicle Subsurface Station"
            },
            {
                "value": "215600",
                "label": "General Sea Surface Station"
            },
            {
                "value": "215700",
                "label": "Antisubmarine Warfare (ASW) Sea Surface Station"
            },
            {
                "value": "215800",
                "label": "Mine Warfare Sea Surface Station"
            },
            {
                "value": "215900",
                "label": "Non-Combatant Sea Surface Station"
            },
            {
                "value": "216000",
                "label": "Picket Sea Surface Station"
            },
            {
                "value": "216100",
                "label": "Rendezvous Sea Surface Station"
            },
            {
                "value": "216200",
                "label": "Replenishment at Sea Surface Station"
            },
            {
                "value": "216300",
                "label": "Rescue Sea Surface Station"
            },
            {
                "value": "216400",
                "label": "Surface Warfare Sea Surface Station"
            },
            {
                "value": "216500",
                "label": "Unmanned Underwater Vehicle Sea Surface Station"
            },
            {
                "value": "216600",
                "label": "Antisubmarine Warfare (ASW) Unmanned Underwater Vehicle Sea Surface Station"
            },
            {
                "value": "216700",
                "label": "Mine Warfare Unmanned Underwater Vehicle Sea Surface Station"
            },
            {
                "value": "216800",
                "label": "Remote Multi-Mission Vehicle Mine Warfare Unmanned Underwater Sea Surface Station"
            },
            {
                "value": "216900",
                "label": "Surface Warfare Mine Warfare Unmanned Underwater Vehicle Sea Surface Station"
            },
            {
                "value": "217000",
                "label": "Shore Control Station"
            },
            {
                "value": "217100",
                "label": "General Route"
            },
            {
                "value": "217200",
                "label": "Diversion Route"
            },
            {
                "value": "217300",
                "label": "Position and Intended Movement (PIM) Route"
            },
            {
                "value": "217400",
                "label": "Picket Route"
            },
            {
                "value": "217500",
                "label": "Point R Route"
            },
            {
                "value": "217600",
                "label": "Rendezvous Route"
            },
            {
                "value": "217700",
                "label": "Waypoint Route"
            },
            {
                "value": "217800",
                "label": "Clutter, Stationary or Cease Reporting"
            },
            {
                "value": "217900",
                "label": "Tentative or Provisional Track"
            },
            {
                "value": "218000",
                "label": "Distressed Vessel"
            },
            {
                "value": "218100",
                "label": "Ditched Aircraft/Downed Aircraft"
            },
            {
                "value": "218200",
                "label": "Person in Water/Bailout"
            },
            {
                "value": "218300",
                "label": "Iceberg"
            },
            {
                "value": "218500",
                "label": "Oil Rig"
            },
            {
                "value": "218600",
                "label": "Sea Mine-Like"
            },
            {
                "value": "218700",
                "label": "Bottom Return/Non-Mine, Mine-Like Bottom Object (NOMBO)"
            },
            {
                "value": "218800",
                "label": "Bottom Return/Non-Mine, Mine-Like Bottom Object (NOMBO)/Installation Manmade"
            },
            {
                "value": "218900",
                "label": "Marine Life"
            },
            {
                "value": "219000",
                "label": "Sea Anomaly (Wake, Current, Knuckle)"
            },
            {
                "value": "219100",
                "label": "Bottom Return/Non-MILCO, Wreck, Dangerous"
            },
            {
                "value": "219200",
                "label": "Bottom Return/Non-MILCO, Wreck, Non Dangerous"
            },
            {
                "value": "240601",
                "label": "Point or Single Target"
            },
            {
                "value": "240602",
                "label": "Nuclear Target"
            },
            {
                "value": "240603",
                "label": "Target-Recorded"
            },
            {
                "value": "240900",
                "label": "Fire Support Station"
            },
            {
                "value": "250100",
                "label": "Firing Point"
            },
            {
                "value": "250200",
                "label": "Hide Point"
            },
            {
                "value": "250300",
                "label": "Launch Point"
            },
            {
                "value": "250400",
                "label": "Reload Point"
            },
            {
                "value": "250500",
                "label": "Survey Control Point"
            },
            {
                "value": "250600",
                "label": "Known Point"
            },
            {
                "value": "280200",
                "label": "Antipersonnel Mine"
            },
            {
                "value": "280201",
                "label": "Antipersonnel Mine with Directional Effects"
            },
            {
                "value": "280300",
                "label": "Antitank Mine"
            },
            {
                "value": "280400",
                "label": "Antitank Mine with Anti-handling Device"
            },
            {
                "value": "280500",
                "label": "Wide Area Antitank Mine"
            },
            {
                "value": "280600",
                "label": "Unspecified Mine"
            },
            {
                "value": "280700",
                "label": "Booby Trap"
            },
            {
                "value": "280800",
                "label": "Engineer Regulating Point"
            },
            {
                "value": "280900",
                "label": "Shelter"
            },
            {
                "value": "281000",
                "label": "Above Ground Shelter"
            },
            {
                "value": "281100",
                "label": "Below Ground Shelter"
            },
            {
                "value": "281200",
                "label": "Fort"
            },
            {
                "value": "281300",
                "label": "Chemical Event"
            },
            {
                "value": "281301",
                "label": "Toxic Industrial Material"
            },
            {
                "value": "281400",
                "label": "Biological Event"
            },
            {
                "value": "281401",
                "label": "Toxic Industrial Material"
            },
            {
                "value": "281500",
                "label": "Nuclear Event"
            },
            {
                "value": "281600",
                "label": "Nuclear Fallout Producing Event"
            },
            {
                "value": "281700",
                "label": "Radiological Event"
            },
            {
                "value": "281701",
                "label": "Toxic Industrial Material"
            },
            {
                "value": "281800",
                "label": "General Decontamination Point/Site"
            },
            {
                "value": "281801",
                "label": "Alternate"
            },
            {
                "value": "281802",
                "label": "Equipment"
            },
            {
                "value": "281803",
                "label": "Troop"
            },
            {
                "value": "281804",
                "label": "Equipment/Troop"
            },
            {
                "value": "281805",
                "label": "Operational"
            },
            {
                "value": "281806",
                "label": "Thorough"
            },
            {
                "value": "281807",
                "label": "Main Equipment"
            },
            {
                "value": "281808",
                "label": "Forward Troop"
            },
            {
                "value": "281809",
                "label": "Wounded Personnel"
            },
            {
                "value": "281901",
                "label": "Fixed and Prefabricated"
            },
            {
                "value": "281902",
                "label": "Movable"
            },
            {
                "value": "281903",
                "label": "Movable and Prefabricated"
            },
            {
                "value": "282001",
                "label": "Tower, Low"
            },
            {
                "value": "282002",
                "label": "Tower, High"
            },
            {
                "value": "320101",
                "label": "Ambulance Exchange Point"
            },
            {
                "value": "320102",
                "label": "Ambulance Control Point"
            },
            {
                "value": "320103",
                "label": "Ambulance Load Point"
            },
            {
                "value": "320104",
                "label": "Ambulance Relay Point"
            },
            {
                "value": "320200",
                "label": "Ammunition Supply Point"
            },
            {
                "value": "320300",
                "label": "Ammunition Transfer and Holding Point"
            },
            {
                "value": "320400",
                "label": "Cannibalization Point"
            },
            {
                "value": "320500",
                "label": "Casualty Collection Point"
            },
            {
                "value": "320600",
                "label": "Civilian Collection Point"
            },
            {
                "value": "320700",
                "label": "Detainee Collection Point"
            },
            {
                "value": "320800",
                "label": "Enemy Prisoner of War (EPW) Collection Point"
            },
            {
                "value": "320900",
                "label": "Logistics Release Point (LRP)"
            },
            {
                "value": "321000",
                "label": "Maintenance Collection Point (MCP)"
            },
            {
                "value": "321100",
                "label": "Medical Evacuation Point (MEDEVAC) Pick-Up Point"
            },
            {
                "value": "321200",
                "label": "Rearm, Refuel and Resupply Point (R3P)"
            },
            {
                "value": "321300",
                "label": "Refuel on the Move (ROM) Point"
            },
            {
                "value": "321400",
                "label": "Traffic Control Post (TCP)"
            },
            {
                "value": "321500",
                "label": "Trailer Transfer Point (TTP)"
            },
            {
                "value": "321600",
                "label": "Unit Maintenance Collection Point (UNCP)"
            },
            {
                "value": "321700",
                "label": "General Supply Point"
            },
            {
                "value": "321701",
                "label": "NATO Class I"
            },
            {
                "value": "321702",
                "label": "NATO Class II"
            },
            {
                "value": "321703",
                "label": "NATO Class III"
            },
            {
                "value": "321704",
                "label": "NATO Class IV"
            },
            {
                "value": "321705",
                "label": "NATO Class V"
            },
            {
                "value": "321706",
                "label": "NATO Multiple Class"
            },
            {
                "value": "321707",
                "label": "US Class I"
            },
            {
                "value": "321708",
                "label": "US Class II"
            },
            {
                "value": "321709",
                "label": "US Class III"
            },
            {
                "value": "321710",
                "label": "US Class IV"
            },
            {
                "value": "321711",
                "label": "US Class V"
            },
            {
                "value": "321712",
                "label": "US Class VI"
            },
            {
                "value": "321713",
                "label": "US Class VII"
            },
            {
                "value": "321714",
                "label": "US Class VIII"
            },
            {
                "value": "321715",
                "label": "US Class IX"
            },
            {
                "value": "321716",
                "label": "US Class X"
            },
            {
                "value": "321800",
                "label": "Medical Supply Point"
            },
            {
                "value": "321900",
                "label": "Mortuary Affairs Collection Point"
            },
            {
                "value": "340900",
                "label": "Destroy"
            },
            {
                "value": "341600",
                "label": "Neutralize"
            }
        ],
        "modifier1": [],
        "modifier2": []
    },
    {
        "value": "27",
        "label": "Dismounted individuals",
        "mainIcons": [
            {
                "value": "000000",
                "label": "Unspecified"
            },
            {
                "value": "110000",
                "label": "Military",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "110200",
                "label": "Activity/Task",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "110201",
                "label": "Explosive Ordnance Disposal"
            },
            {
                "value": "110202",
                "label": "Field Artillery Observer"
            },
            {
                "value": "110203",
                "label": "Joint Fire Support"
            },
            {
                "value": "110204",
                "label": "Liaison"
            },
            {
                "value": "110205",
                "label": "Messenger"
            },
            {
                "value": "110206",
                "label": "Military Police"
            },
            {
                "value": "110207",
                "label": "Observer"
            },
            {
                "value": "110208",
                "label": "Security"
            },
            {
                "value": "110209",
                "label": "Sniper"
            },
            {
                "value": "110210",
                "label": "Special Operation Forces"
            },
            {
                "value": "110211",
                "label": "Designated Marksman"
            },
            {
                "value": "110212",
                "label": "Medic"
            },
            {
                "value": "110213",
                "label": "Signaler"
            },
            {
                "value": "110214",
                "label": "Reconnaissance"
            },
            {
                "value": "110215",
                "label": "Infantry"
            },
            {
                "value": "110216",
                "label": "Close Protection"
            },
            {
                "value": "110217",
                "label": "Crowd and Riot Control"
            },
            {
                "value": "110218",
                "label": "SWAT"
            },
            {
                "value": "110219",
                "label": "Demolition"
            },
            {
                "value": "110220",
                "label": "Commander (CDR)"
            },
            {
                "value": "110221",
                "label": "Second In Command (SIC)"
            },
            {
                "value": "110300",
                "label": "Lethal Weapons",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "110301",
                "label": "Rifle"
            },
            {
                "value": "110302",
                "label": "Single Shot Rifle"
            },
            {
                "value": "110303",
                "label": "Semiautomatic Rifle"
            },
            {
                "value": "110304",
                "label": "Automatic Rifle"
            },
            {
                "value": "110305",
                "label": "Machine Gun"
            },
            {
                "value": "110306",
                "label": "Machine Gun - Light"
            },
            {
                "value": "110307",
                "label": "Machine Gun - Medium"
            },
            {
                "value": "110308",
                "label": "Machine Gun - Heavy"
            },
            {
                "value": "110309",
                "label": "Grenade Launcher"
            },
            {
                "value": "110310",
                "label": "Grenade Launcher - Light"
            },
            {
                "value": "110311",
                "label": "Grenade Launcher - Medium"
            },
            {
                "value": "110312",
                "label": "Grenade Launcher - Heavy"
            },
            {
                "value": "110313",
                "label": "Flame Thrower"
            },
            {
                "value": "110314",
                "label": "Mortar"
            },
            {
                "value": "110315",
                "label": "Single Rocket Launcher"
            },
            {
                "value": "110316",
                "label": "Antitank Rocket Launcher"
            },
            {
                "value": "110400",
                "label": "Non-Lethal Weapons",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "110401",
                "label": "Non-Lethal Weapon"
            },
            {
                "value": "110402",
                "label": "Non-Lethal Grenade Launcher"
            },
            {
                "value": "110403",
                "label": "Taser"
            }
        ],
        "modifier1": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "52",
                "label": "Battalion"
            },
            {
                "value": "23",
                "label": "Commander (CDR)"
            },
            {
                "value": "51",
                "label": "Company"
            },
            {
                "value": "25",
                "label": "Demolition"
            },
            {
                "value": "17",
                "label": "Designated Marksman"
            },
            {
                "value": "11",
                "label": "Field Artillery Observer"
            },
            {
                "value": "46",
                "label": "Individual"
            },
            {
                "value": "22",
                "label": "Infantry"
            },
            {
                "value": "12",
                "label": "Joint Fire Support"
            },
            {
                "value": "13",
                "label": "Liaison"
            },
            {
                "value": "14",
                "label": "Messenger"
            },
            {
                "value": "15",
                "label": "Military Police"
            },
            {
                "value": "16",
                "label": "Observer"
            },
            {
                "value": "50",
                "label": "Platoon/Detachment"
            },
            {
                "value": "26",
                "label": "Police"
            },
            {
                "value": "21",
                "label": "Reconnaissance"
            },
            {
                "value": "53",
                "label": "Regiment/Group"
            },
            {
                "value": "24",
                "label": "Second In Command (SIC)"
            },
            {
                "value": "49",
                "label": "Section"
            },
            {
                "value": "20",
                "label": "Signaler"
            },
            {
                "value": "48",
                "label": "Squad"
            },
            {
                "value": "47",
                "label": "Team/Crew"
            },
            {
                "value": "107",
                "label": "Armored",
                "subtext": "Capability"
            },
            {
                "value": "106",
                "label": "Attack or Attack/Strike",
                "subtext": "Capability"
            },
            {
                "value": "108",
                "label": "Ballistic Missile/Ballistic Missile Defense Shooter",
                "subtext": "Capability"
            },
            {
                "value": "109",
                "label": "Bridge/Bridging",
                "subtext": "Capability"
            },
            {
                "value": "110",
                "label": "Cargo",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Close Protection",
                "subtext": "Capability"
            },
            {
                "value": "121",
                "label": "Combat",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Command and Control",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Command Post Node",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Crowd and Riot Control",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "164",
                "label": "Directed Energy",
                "subtext": "Capability"
            },
            {
                "value": "166",
                "label": "Electromagnetic",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Explosive Ordnance Disposal",
                "subtext": "Capability"
            },
            {
                "value": "133",
                "label": "Guided Missile",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Intelligence Surveillance Reconnaissance",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Joint Network Node",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "126",
                "label": "Maintenance",
                "subtext": "Capability"
            },
            {
                "value": "127",
                "label": "Medevac/Medic/Medical",
                "subtext": "Capability"
            },
            {
                "value": "113",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "134",
                "label": "Other Guided Missile",
                "subtext": "Capability"
            },
            {
                "value": "135",
                "label": "Petroleum/Petroleum Oil and Lubricants",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Retransmission Site",
                "subtext": "Capability"
            },
            {
                "value": "128",
                "label": "Search and Rescue",
                "subtext": "Capability"
            },
            {
                "value": "129",
                "label": "Security",
                "subtext": "Capability"
            },
            {
                "value": "130",
                "label": "Sniper",
                "subtext": "Capability"
            },
            {
                "value": "131",
                "label": "Special Operations Forces",
                "subtext": "Capability"
            },
            {
                "value": "132",
                "label": "Special Weapons and Tactics (SWAT)",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Utility",
                "subtext": "Capability"
            },
            {
                "value": "136",
                "label": "Water",
                "subtext": "Capability"
            },
            {
                "value": "137",
                "label": "Weapon or Weapons",
                "subtext": "Capability"
            },
            {
                "value": "139",
                "label": "Biological",
                "subtext": "CBRN"
            },
            {
                "value": "138",
                "label": "Chemical",
                "subtext": "CBRN"
            },
            {
                "value": "142",
                "label": "Decontamination",
                "subtext": "CBRN"
            },
            {
                "value": "141",
                "label": "Nuclear",
                "subtext": "CBRN"
            },
            {
                "value": "140",
                "label": "Radiological",
                "subtext": "CBRN"
            },
            {
                "value": "145",
                "label": "Accident",
                "subtext": "Composite Loss or Incident Qualifier"
            },
            {
                "value": "146",
                "label": "Assassination",
                "subtext": "Crime"
            },
            {
                "value": "147",
                "label": "Execution",
                "subtext": "Crime"
            },
            {
                "value": "165",
                "label": "Hijacker",
                "subtext": "Crime"
            },
            {
                "value": "148",
                "label": "Kidnapping",
                "subtext": "Crime"
            },
            {
                "value": "149",
                "label": "Piracy",
                "subtext": "Crime"
            },
            {
                "value": "150",
                "label": "Rape",
                "subtext": "Crime"
            },
            {
                "value": "151",
                "label": "Antisubmarine Warfare",
                "subtext": "Mission Area"
            },
            {
                "value": "152",
                "label": "Escort",
                "subtext": "Mission Area"
            },
            {
                "value": "153",
                "label": "Mine Countermeasures",
                "subtext": "Mission Area"
            },
            {
                "value": "154",
                "label": "Mine Warfare",
                "subtext": "Mission Area",
                "remarks": "APP-06 uses 'MW'"
            },
            {
                "value": "155",
                "label": "Surface Warfare",
                "subtext": "Mission area"
            },
            {
                "value": "102",
                "label": "Fixed Wing",
                "subtext": "Mobility",
                "remarks": "Not used by USAF"
            },
            {
                "value": "101",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tilt-Rotor",
                "subtext": "Mobility"
            },
            {
                "value": "100",
                "label": "Unmanned Aircraft (UA)/ Unmanned Aerial Vehicle (UAV)/ Unmanned Aircraft System (UAS)/ Remote Piloted Vehicle (RPV)",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "VSTOL/VTOL or Helicopter Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "143",
                "label": "Civilian",
                "subtext": "Organization"
            },
            {
                "value": "144",
                "label": "Government Organization / Government Organization Member",
                "subtext": "Organization"
            },
            {
                "value": "163",
                "label": "Battalion",
                "subtext": "Support Level"
            },
            {
                "value": "119",
                "label": "Brigade",
                "subtext": "Support Level"
            },
            {
                "value": "156",
                "label": "Command",
                "subtext": "Support Level"
            },
            {
                "value": "157",
                "label": "Company",
                "subtext": "Support Level"
            },
            {
                "value": "158",
                "label": "Platoon/Detachment",
                "subtext": "Support Level"
            },
            {
                "value": "159",
                "label": "Regiment Group",
                "subtext": "Support Level"
            },
            {
                "value": "160",
                "label": "Section",
                "subtext": "Support Level"
            },
            {
                "value": "161",
                "label": "Squad",
                "subtext": "Support Level"
            },
            {
                "value": "162",
                "label": "Team/Crew",
                "subtext": "Support Level"
            }
        ],
        "modifier2": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "04",
                "label": "Functional Staff Area J1"
            },
            {
                "value": "05",
                "label": "Functional Staff Area J2"
            },
            {
                "value": "06",
                "label": "Functional Staff Area J3"
            },
            {
                "value": "07",
                "label": "Functional Staff Area J4"
            },
            {
                "value": "08",
                "label": "Functional Staff Area J5"
            },
            {
                "value": "09",
                "label": "Functional Staff Area J6"
            },
            {
                "value": "10",
                "label": "Functional Staff Area J7"
            },
            {
                "value": "11",
                "label": "Functional Staff Area J8"
            },
            {
                "value": "12",
                "label": "Functional Staff Area J9"
            },
            {
                "value": "24",
                "label": "Rank Code OF-D"
            },
            {
                "value": "34",
                "label": "Rank Code WO-1"
            },
            {
                "value": "35",
                "label": "Rank Code WO-2"
            },
            {
                "value": "36",
                "label": "Rank Code WO-3"
            },
            {
                "value": "37",
                "label": "Rank Code WO-4"
            },
            {
                "value": "38",
                "label": "Rank Code WO-5"
            },
            {
                "value": "25",
                "label": "Rank E-1 {Rank Code OR-1}"
            },
            {
                "value": "26",
                "label": "Rank E-2 {Rank Code OR-2}"
            },
            {
                "value": "27",
                "label": "Rank E-3 {Rank Code OR-3}"
            },
            {
                "value": "28",
                "label": "Rank E-4 {Rank Code OR-4}"
            },
            {
                "value": "29",
                "label": "Rank E-5 {Rank Code OR-5}"
            },
            {
                "value": "30",
                "label": "Rank E-6 {Rank Code OR-6}"
            },
            {
                "value": "31",
                "label": "Rank E-7 {Rank Code OR-7}"
            },
            {
                "value": "32",
                "label": "Rank E-8 {Rank Code OR-8}"
            },
            {
                "value": "33",
                "label": "Rank E-9 {Rank Code OR-9}"
            },
            {
                "value": "14",
                "label": "Rank O-1/O-2 {Rank Code OF-1}"
            },
            {
                "value": "22",
                "label": "Rank O-10 {Rank Code OF-9}"
            },
            {
                "value": "23",
                "label": "Rank O-11 {Rank Code OF-10}"
            },
            {
                "value": "15",
                "label": "Rank O-3 {Rank Code OF-2}"
            },
            {
                "value": "16",
                "label": "Rank O-4 {Rank Code OF-3}"
            },
            {
                "value": "17",
                "label": "Rank O-5 Rank Code OF-4}"
            },
            {
                "value": "18",
                "label": "Rank O-6 {Rank Code OF-5}"
            },
            {
                "value": "19",
                "label": "Rank O-7 {Rank Code OF-6}"
            },
            {
                "value": "20",
                "label": "Rank O-8 {Rank Code OF-7}"
            },
            {
                "value": "21",
                "label": "Rank O-9 {Rank Code OF-8}"
            },
            {
                "value": "03",
                "label": "Video Imagery (Combat Camera)"
            },
            {
                "value": "110",
                "label": "Autonomous Control",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Close Range",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Expendable",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "121",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Light and Medium",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Long Range",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Medical Bed",
                "subtext": "Capability"
            },
            {
                "value": "119",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Medium Range",
                "subtext": "Capability"
            },
            {
                "value": "113",
                "label": "Mountain",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Multifunctional",
                "subtext": "Capability"
            },
            {
                "value": "102",
                "label": "Railroad/Railway",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Remotely Piloted",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Security Force Assistance",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Short Range",
                "subtext": "Capability"
            },
            {
                "value": "100",
                "label": "Airborne",
                "subtext": "Mobility"
            },
            {
                "value": "101",
                "label": "Bicycle Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "107",
                "label": "Fixed Wing",
                "subtext": "Mobility"
            },
            {
                "value": "109",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "108",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Ski",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tracked",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "Wheeled (Limited Cross Country)",
                "subtext": "Mobility"
            },
            {
                "value": "106",
                "label": "Wheeled X (Cross Country)",
                "subtext": "Mobility"
            }
        ]
    },
    {
        "value": "30",
        "label": "Sea surface",
        "mainIcons": [
            {
                "value": "000000",
                "label": "Unspecified"
            },
            {
                "value": "110000",
                "label": "Military",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "120000",
                "label": "Military Combatant",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "120100",
                "label": "Carrier"
            },
            {
                "value": "120200",
                "label": "Surface Combatant, Line"
            },
            {
                "value": "120201",
                "label": "Battleship"
            },
            {
                "value": "120202",
                "label": "Cruiser"
            },
            {
                "value": "120203",
                "label": "Destroyer"
            },
            {
                "value": "120204",
                "label": "Frigate"
            },
            {
                "value": "120205",
                "label": "Corvette"
            },
            {
                "value": "120206",
                "label": "Littoral Combatant Ship"
            },
            {
                "value": "120300",
                "label": "Amphibious Warfare Ship"
            },
            {
                "value": "120301",
                "label": "Amphibious Command Ship"
            },
            {
                "value": "120302",
                "label": "Amphibious Assault, Non-specified"
            },
            {
                "value": "120303",
                "label": "Amphibious Assault Ship, General"
            },
            {
                "value": "120304",
                "label": "Amphibious Assault Ship, Multipurpose"
            },
            {
                "value": "120305",
                "label": "Amphibious Assault Ship, Helicopter"
            },
            {
                "value": "120306",
                "label": "Amphibious Transport Dock"
            },
            {
                "value": "120307",
                "label": "Landing Ship"
            },
            {
                "value": "120308",
                "label": "Landing Craft"
            },
            {
                "value": "120400",
                "label": "Mine Warfare Ship"
            },
            {
                "value": "120401",
                "label": "Mine Layer"
            },
            {
                "value": "120402",
                "label": "Mine Sweeper"
            },
            {
                "value": "120403",
                "label": "Mine Sweeper, Drone"
            },
            {
                "value": "120404",
                "label": "Mine Hunter"
            },
            {
                "value": "120405",
                "label": "Mine Countermeasures"
            },
            {
                "value": "120406",
                "label": "Mine Countermeasures, Support Ship"
            },
            {
                "value": "120500",
                "label": "Patrol Boat"
            },
            {
                "value": "120501",
                "label": "Patrol Craft, Submarine Chaser/Escort, General"
            },
            {
                "value": "120502",
                "label": "Patrol Ship, General"
            },
            {
                "value": "120600",
                "label": "Decoy"
            },
            {
                "value": "120700",
                "label": "Unmanned Surface Water Vehicle (USV)"
            },
            {
                "value": "120800",
                "label": "Speedboat"
            },
            {
                "value": "120801",
                "label": "Rigid-Hull Inflatable Boat (RHIB)"
            },
            {
                "value": "120900",
                "label": "Jet Ski"
            },
            {
                "value": "121000",
                "label": "Navy Task Organization"
            },
            {
                "value": "121001",
                "label": "Navy Task Element"
            },
            {
                "value": "121002",
                "label": "Navy Task Force"
            },
            {
                "value": "121003",
                "label": "Navy Task Group"
            },
            {
                "value": "121004",
                "label": "Navy Task Unit"
            },
            {
                "value": "121005",
                "label": "Convoy"
            },
            {
                "value": "121100",
                "label": "Sea-Based X-Band Radar"
            },
            {
                "value": "130000",
                "label": "Military Non Combatant"
            },
            {
                "value": "130100",
                "label": "Auxiliary Ship"
            },
            {
                "value": "130101",
                "label": "Ammunition Ship"
            },
            {
                "value": "130102",
                "label": "Naval Stores Ship"
            },
            {
                "value": "130103",
                "label": "Auxiliary Flag Ship"
            },
            {
                "value": "130104",
                "label": "Intelligence Collector"
            },
            {
                "value": "130105",
                "label": "Oceanographic Research Ship"
            },
            {
                "value": "130106",
                "label": "Survey Ship"
            },
            {
                "value": "130107",
                "label": "Hospital Ship"
            },
            {
                "value": "130108",
                "label": "Naval Cargo Ship"
            },
            {
                "value": "130109",
                "label": "Combat Support Ship, Fast"
            },
            {
                "value": "130110",
                "label": "Oiler, Replenishment"
            },
            {
                "value": "130111",
                "label": "Repair Ship"
            },
            {
                "value": "130112",
                "label": "Submarine Tender"
            },
            {
                "value": "130113",
                "label": "Tug, Ocean Going"
            },
            {
                "value": "130200",
                "label": "Service Craft/Yard"
            },
            {
                "value": "130201",
                "label": "Barge, not Self-Propelled"
            },
            {
                "value": "130202",
                "label": "Barge, Self-Propelled"
            },
            {
                "value": "130203",
                "label": "Tug, Harbor"
            },
            {
                "value": "130204",
                "label": "Launch"
            },
            {
                "value": "140000",
                "label": "Civilian"
            },
            {
                "value": "140100",
                "label": "Merchant Ship"
            },
            {
                "value": "140101",
                "label": "Cargo, General"
            },
            {
                "value": "140102",
                "label": "Container Ship"
            },
            {
                "value": "140103",
                "label": "Dredge"
            },
            {
                "value": "140104",
                "label": "Roll On/Roll Off"
            },
            {
                "value": "140105",
                "label": "Ferry"
            },
            {
                "value": "140106",
                "label": "Heavy Lift"
            },
            {
                "value": "140107",
                "label": "Hovercraft"
            },
            {
                "value": "140108",
                "label": "Lash Carrier (with Barges)"
            },
            {
                "value": "140109",
                "label": "Oiler/Tanker"
            },
            {
                "value": "140110",
                "label": "Passenger"
            },
            {
                "value": "140111",
                "label": "Tug, Ocean Going"
            },
            {
                "value": "140112",
                "label": "Tow"
            },
            {
                "value": "140113",
                "label": "Transport Ship, Hazardous Material"
            },
            {
                "value": "140114",
                "label": "Junk/Dhow"
            },
            {
                "value": "140115",
                "label": "Barge, not Self-Propelled"
            },
            {
                "value": "140116",
                "label": "Hospital Ship"
            },
            {
                "value": "140200",
                "label": "Fishing Vessel"
            },
            {
                "value": "140201",
                "label": "Drifter"
            },
            {
                "value": "140202",
                "label": "Trawler"
            },
            {
                "value": "140203",
                "label": "Dredger"
            },
            {
                "value": "140300",
                "label": "Law Enforcement Vessel"
            },
            {
                "value": "140400",
                "label": "Leisure Craft, Sailing"
            },
            {
                "value": "140500",
                "label": "Leisure Craft, Motorized"
            },
            {
                "value": "140501",
                "label": "Rigid-Hull Inflatable Boat (RHIB)"
            },
            {
                "value": "140502",
                "label": "Speedboat"
            },
            {
                "value": "140600",
                "label": "Jet Ski"
            },
            {
                "value": "140700",
                "label": "Unmanned Surface Water Vehicle (USV)"
            },
            {
                "value": "150000",
                "label": "Own Ship"
            },
            {
                "value": "160000",
                "label": "Fused Track",
                "remarks": "All fused tracks shall have a pending standard identity frame."
            },
            {
                "value": "170000",
                "label": "Manual Track"
            }
        ],
        "modifier1": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "18",
                "label": "Drone-Equipped",
                "subtext": "Asset Capability"
            },
            {
                "value": "107",
                "label": "Armored",
                "subtext": "Capability"
            },
            {
                "value": "106",
                "label": "Attack or Attack/Strike",
                "subtext": "Capability"
            },
            {
                "value": "108",
                "label": "Ballistic Missile/Ballistic Missile Defense Shooter",
                "subtext": "Capability"
            },
            {
                "value": "109",
                "label": "Bridge/Bridging",
                "subtext": "Capability"
            },
            {
                "value": "110",
                "label": "Cargo",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Close Protection",
                "subtext": "Capability"
            },
            {
                "value": "121",
                "label": "Combat",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Command and Control",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Command Post Node",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Crowd and Riot Control",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "164",
                "label": "Directed Energy",
                "subtext": "Capability"
            },
            {
                "value": "166",
                "label": "Electromagnetic",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Explosive Ordnance Disposal",
                "subtext": "Capability"
            },
            {
                "value": "133",
                "label": "Guided Missile",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Intelligence Surveillance Reconnaissance",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Joint Network Node",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "126",
                "label": "Maintenance",
                "subtext": "Capability"
            },
            {
                "value": "127",
                "label": "Medevac/Medic/Medical",
                "subtext": "Capability"
            },
            {
                "value": "113",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "134",
                "label": "Other Guided Missile",
                "subtext": "Capability"
            },
            {
                "value": "135",
                "label": "Petroleum/Petroleum Oil and Lubricants",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Retransmission Site",
                "subtext": "Capability"
            },
            {
                "value": "128",
                "label": "Search and Rescue",
                "subtext": "Capability"
            },
            {
                "value": "129",
                "label": "Security",
                "subtext": "Capability"
            },
            {
                "value": "130",
                "label": "Sniper",
                "subtext": "Capability"
            },
            {
                "value": "131",
                "label": "Special Operations Forces",
                "subtext": "Capability"
            },
            {
                "value": "132",
                "label": "Special Weapons and Tactics (SWAT)",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Utility",
                "subtext": "Capability"
            },
            {
                "value": "136",
                "label": "Water",
                "subtext": "Capability"
            },
            {
                "value": "137",
                "label": "Weapon or Weapons",
                "subtext": "Capability"
            },
            {
                "value": "139",
                "label": "Biological",
                "subtext": "CBRN"
            },
            {
                "value": "138",
                "label": "Chemical",
                "subtext": "CBRN"
            },
            {
                "value": "142",
                "label": "Decontamination",
                "subtext": "CBRN"
            },
            {
                "value": "141",
                "label": "Nuclear",
                "subtext": "CBRN"
            },
            {
                "value": "140",
                "label": "Radiological",
                "subtext": "CBRN"
            },
            {
                "value": "145",
                "label": "Accident",
                "subtext": "Composite Loss or Incident Qualifier"
            },
            {
                "value": "146",
                "label": "Assassination",
                "subtext": "Crime"
            },
            {
                "value": "147",
                "label": "Execution",
                "subtext": "Crime"
            },
            {
                "value": "165",
                "label": "Hijacker",
                "subtext": "Crime"
            },
            {
                "value": "148",
                "label": "Kidnapping",
                "subtext": "Crime"
            },
            {
                "value": "149",
                "label": "Piracy",
                "subtext": "Crime"
            },
            {
                "value": "150",
                "label": "Rape",
                "subtext": "Crime"
            },
            {
                "value": "02",
                "label": "Antiair Warfare",
                "subtext": "Mission Area"
            },
            {
                "value": "151",
                "label": "Antisubmarine Warfare",
                "subtext": "Mission Area"
            },
            {
                "value": "21",
                "label": "Ballistic Missile Defense, Long-Range Surveillance and Track (LRS&T)",
                "subtext": "Mission Area"
            },
            {
                "value": "05",
                "label": "Electronic Warfare",
                "subtext": "Mission Area"
            },
            {
                "value": "152",
                "label": "Escort",
                "subtext": "Mission Area"
            },
            {
                "value": "09",
                "label": "Medical",
                "subtext": "Mission Area"
            },
            {
                "value": "153",
                "label": "Mine Countermeasures",
                "subtext": "Mission Area"
            },
            {
                "value": "154",
                "label": "Mine Warfare",
                "subtext": "Mission Area",
                "remarks": "APP-06 uses 'MW'"
            },
            {
                "value": "08",
                "label": "Missile Defense",
                "subtext": "Mission Area"
            },
            {
                "value": "01",
                "label": "Own Ship",
                "subtext": "Mission Area",
                "remarks": "APP-06"
            },
            {
                "value": "11",
                "label": "Remote Multi-mission Vehicle (RMV)",
                "subtext": "Mission Area",
                "remarks": "US only"
            },
            {
                "value": "22",
                "label": "Sea-Base X-Band",
                "subtext": "Mission Area",
                "remarks": "Used with SBX Radar"
            },
            {
                "value": "155",
                "label": "Surface Warfare",
                "subtext": "Mission area"
            },
            {
                "value": "102",
                "label": "Fixed Wing",
                "subtext": "Mobility",
                "remarks": "Not used by USAF"
            },
            {
                "value": "101",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tilt-Rotor",
                "subtext": "Mobility"
            },
            {
                "value": "100",
                "label": "Unmanned Aircraft (UA)/ Unmanned Aerial Vehicle (UAV)/ Unmanned Aircraft System (UAS)/ Remote Piloted Vehicle (RPV)",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "VSTOL/VTOL or Helicopter Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "143",
                "label": "Civilian",
                "subtext": "Organization"
            },
            {
                "value": "144",
                "label": "Government Organization / Government Organization Member",
                "subtext": "Organization"
            },
            {
                "value": "163",
                "label": "Battalion",
                "subtext": "Support Level"
            },
            {
                "value": "119",
                "label": "Brigade",
                "subtext": "Support Level"
            },
            {
                "value": "156",
                "label": "Command",
                "subtext": "Support Level"
            },
            {
                "value": "157",
                "label": "Company",
                "subtext": "Support Level"
            },
            {
                "value": "158",
                "label": "Platoon/Detachment",
                "subtext": "Support Level"
            },
            {
                "value": "159",
                "label": "Regiment Group",
                "subtext": "Support Level"
            },
            {
                "value": "160",
                "label": "Section",
                "subtext": "Support Level"
            },
            {
                "value": "161",
                "label": "Squad",
                "subtext": "Support Level"
            },
            {
                "value": "162",
                "label": "Team/Crew",
                "subtext": "Support Level"
            },
            {
                "value": "17",
                "label": "Torpedo",
                "subtext": "Weapons Capability"
            }
        ],
        "modifier2": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "110",
                "label": "Autonomous Control",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Close Range",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Expendable",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "121",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Light and Medium",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Long Range",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Medical Bed",
                "subtext": "Capability"
            },
            {
                "value": "119",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Medium Range",
                "subtext": "Capability"
            },
            {
                "value": "113",
                "label": "Mountain",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Multifunctional",
                "subtext": "Capability"
            },
            {
                "value": "102",
                "label": "Railroad/Railway",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Remotely Piloted",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Security Force Assistance",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Short Range",
                "subtext": "Capability"
            },
            {
                "value": "05",
                "label": "Dock",
                "subtext": "Cargo Capacity"
            },
            {
                "value": "06",
                "label": "Logistics",
                "subtext": "Cargo Capacity"
            },
            {
                "value": "07",
                "label": "Tank",
                "subtext": "Cargo Capacity"
            },
            {
                "value": "08",
                "label": "Vehicle",
                "subtext": "Cargo Capacity"
            },
            {
                "value": "100",
                "label": "Airborne",
                "subtext": "Mobility"
            },
            {
                "value": "101",
                "label": "Bicycle Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "107",
                "label": "Fixed Wing",
                "subtext": "Mobility"
            },
            {
                "value": "109",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "108",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Ski",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tracked",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "Wheeled (Limited Cross Country)",
                "subtext": "Mobility"
            },
            {
                "value": "106",
                "label": "Wheeled X (Cross Country)",
                "subtext": "Mobility"
            },
            {
                "value": "11",
                "label": "Air-Cushioned (NATO)",
                "subtext": "Ship Mobility"
            },
            {
                "value": "10",
                "label": "Air-Cushioned (US)",
                "subtext": "Ship Mobility"
            },
            {
                "value": "09",
                "label": "Fast",
                "subtext": "Ship Mobility"
            },
            {
                "value": "12",
                "label": "Hydrofoil",
                "subtext": "Ship Mobility"
            },
            {
                "value": "01",
                "label": "Nuclear Powered",
                "subtext": "Ship Propulsion"
            }
        ]
    },
    {
        "value": "35",
        "label": "Sea subsurface",
        "mainIcons": [
            {
                "value": "000000",
                "label": "Unspecified"
            },
            {
                "value": "110000",
                "label": "Military"
            },
            {
                "value": "110100",
                "label": "Submarine"
            },
            {
                "value": "110101",
                "label": "Submarine, Surfaced"
            },
            {
                "value": "110102",
                "label": "Submarine, Snorkeling"
            },
            {
                "value": "110103",
                "label": "Submarine, Bottomed"
            },
            {
                "value": "110200",
                "label": "Other Submersible"
            },
            {
                "value": "110300",
                "label": "Nonsubmarine"
            },
            {
                "value": "110400",
                "label": "Autonomous Underwater Vehicle (AUV)/Unmanned Underwater Vehicle (UUV)"
            },
            {
                "value": "110500",
                "label": "Diver"
            },
            {
                "value": "120000",
                "label": "Civilian"
            },
            {
                "value": "120100",
                "label": "Submersible"
            },
            {
                "value": "120200",
                "label": "Autonomous Underwater Vehicle (AUV)/ Unmanned Underwater Vehicle (UUV)"
            },
            {
                "value": "120300",
                "label": "Diver"
            },
            {
                "value": "130000",
                "label": "Weapon"
            },
            {
                "value": "130100",
                "label": "Torpedo"
            },
            {
                "value": "130200",
                "label": "Improvised Explosive Device (IED)",
                "remarks": "Used with hostile standard identity only."
            },
            {
                "value": "130300",
                "label": "Decoy"
            },
            {
                "value": "140000",
                "label": "Echo Tracker Classifier (ETC) / Possible Contact (POSCON)",
                "remarks": "All ETC/POSCON tracks shall have a pending standard identity frame."
            },
            {
                "value": "150000",
                "label": "Fused Track",
                "remarks": "All fused tracks shall have a pending standard identity frame."
            },
            {
                "value": "160000",
                "label": "Manual Track"
            },
            {
                "value": "200000",
                "label": "Seabed Installation Man-Made, Military"
            },
            {
                "value": "210000",
                "label": "Seabed Installation Man-Made, Non-Military"
            }
        ],
        "modifier1": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "107",
                "label": "Armored",
                "subtext": "Capability"
            },
            {
                "value": "106",
                "label": "Attack or Attack/Strike",
                "subtext": "Capability"
            },
            {
                "value": "108",
                "label": "Ballistic Missile/Ballistic Missile Defense Shooter",
                "subtext": "Capability"
            },
            {
                "value": "109",
                "label": "Bridge/Bridging",
                "subtext": "Capability"
            },
            {
                "value": "110",
                "label": "Cargo",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Close Protection",
                "subtext": "Capability"
            },
            {
                "value": "121",
                "label": "Combat",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Command and Control",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Command Post Node",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Crowd and Riot Control",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "164",
                "label": "Directed Energy",
                "subtext": "Capability"
            },
            {
                "value": "166",
                "label": "Electromagnetic",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Explosive Ordnance Disposal",
                "subtext": "Capability"
            },
            {
                "value": "133",
                "label": "Guided Missile",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Intelligence Surveillance Reconnaissance",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Joint Network Node",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "126",
                "label": "Maintenance",
                "subtext": "Capability"
            },
            {
                "value": "127",
                "label": "Medevac/Medic/Medical",
                "subtext": "Capability"
            },
            {
                "value": "113",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "134",
                "label": "Other Guided Missile",
                "subtext": "Capability"
            },
            {
                "value": "135",
                "label": "Petroleum/Petroleum Oil and Lubricants",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Retransmission Site",
                "subtext": "Capability"
            },
            {
                "value": "128",
                "label": "Search and Rescue",
                "subtext": "Capability"
            },
            {
                "value": "129",
                "label": "Security",
                "subtext": "Capability"
            },
            {
                "value": "130",
                "label": "Sniper",
                "subtext": "Capability"
            },
            {
                "value": "131",
                "label": "Special Operations Forces",
                "subtext": "Capability"
            },
            {
                "value": "132",
                "label": "Special Weapons and Tactics (SWAT)",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Utility",
                "subtext": "Capability"
            },
            {
                "value": "136",
                "label": "Water",
                "subtext": "Capability"
            },
            {
                "value": "137",
                "label": "Weapon or Weapons",
                "subtext": "Capability"
            },
            {
                "value": "139",
                "label": "Biological",
                "subtext": "CBRN"
            },
            {
                "value": "138",
                "label": "Chemical",
                "subtext": "CBRN"
            },
            {
                "value": "142",
                "label": "Decontamination",
                "subtext": "CBRN"
            },
            {
                "value": "141",
                "label": "Nuclear",
                "subtext": "CBRN"
            },
            {
                "value": "140",
                "label": "Radiological",
                "subtext": "CBRN"
            },
            {
                "value": "145",
                "label": "Accident",
                "subtext": "Composite Loss or Incident Qualifier"
            },
            {
                "value": "146",
                "label": "Assassination",
                "subtext": "Crime"
            },
            {
                "value": "147",
                "label": "Execution",
                "subtext": "Crime"
            },
            {
                "value": "165",
                "label": "Hijacker",
                "subtext": "Crime"
            },
            {
                "value": "148",
                "label": "Kidnapping",
                "subtext": "Crime"
            },
            {
                "value": "149",
                "label": "Piracy",
                "subtext": "Crime"
            },
            {
                "value": "150",
                "label": "Rape",
                "subtext": "Crime"
            },
            {
                "value": "151",
                "label": "Antisubmarine Warfare",
                "subtext": "Mission Area"
            },
            {
                "value": "02",
                "label": "Auxiliary",
                "subtext": "Mission Area",
                "remarks": "Used with SUBMARINE entity type only."
            },
            {
                "value": "152",
                "label": "Escort",
                "subtext": "Mission Area"
            },
            {
                "value": "153",
                "label": "Mine Countermeasures",
                "subtext": "Mission Area"
            },
            {
                "value": "154",
                "label": "Mine Warfare",
                "subtext": "Mission Area",
                "remarks": "APP-06 uses 'MW'"
            },
            {
                "value": "155",
                "label": "Surface Warfare",
                "subtext": "Mission area"
            },
            {
                "value": "102",
                "label": "Fixed Wing",
                "subtext": "Mobility",
                "remarks": "Not used by USAF"
            },
            {
                "value": "101",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tilt-Rotor",
                "subtext": "Mobility"
            },
            {
                "value": "100",
                "label": "Unmanned Aircraft (UA)/ Unmanned Aerial Vehicle (UAV)/ Unmanned Aircraft System (UAS)/ Remote Piloted Vehicle (RPV)",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "VSTOL/VTOL or Helicopter Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "143",
                "label": "Civilian",
                "subtext": "Organization"
            },
            {
                "value": "144",
                "label": "Government Organization / Government Organization Member",
                "subtext": "Organization"
            },
            {
                "value": "18",
                "label": "Certain Submarine",
                "subtext": "Submarine Confidence",
                "remarks": "Used with SUBMARINE entity type only."
            },
            {
                "value": "15",
                "label": "Possible Submarine High 3",
                "subtext": "Submarine Confidence",
                "remarks": "Used with SUBMARINE entity type only."
            },
            {
                "value": "16",
                "label": "Possible Submarine High 4",
                "subtext": "Submarine Confidence",
                "remarks": "Used with SUBMARINE entity type only."
            },
            {
                "value": "13",
                "label": "Possible Submarine Low 1",
                "subtext": "Submarine Confidence",
                "remarks": "Used with SUBMARINE entity type only."
            },
            {
                "value": "14",
                "label": "Possible Submarine Low 2",
                "subtext": "Submarine Confidence",
                "remarks": "Used with SUBMARINE entity type only."
            },
            {
                "value": "17",
                "label": "Probable Submarine",
                "subtext": "Submarine Confidence",
                "remarks": "Used with SUBMARINE entity type only."
            },
            {
                "value": "163",
                "label": "Battalion",
                "subtext": "Support Level"
            },
            {
                "value": "119",
                "label": "Brigade",
                "subtext": "Support Level"
            },
            {
                "value": "156",
                "label": "Command",
                "subtext": "Support Level"
            },
            {
                "value": "157",
                "label": "Company",
                "subtext": "Support Level"
            },
            {
                "value": "158",
                "label": "Platoon/Detachment",
                "subtext": "Support Level"
            },
            {
                "value": "159",
                "label": "Regiment Group",
                "subtext": "Support Level"
            },
            {
                "value": "160",
                "label": "Section",
                "subtext": "Support Level"
            },
            {
                "value": "161",
                "label": "Squad",
                "subtext": "Support Level"
            },
            {
                "value": "162",
                "label": "Team/Crew",
                "subtext": "Support Level"
            },
            {
                "value": "19",
                "label": "Anti-torpedo Torpedo",
                "subtext": "Weapons Capability",
                "remarks": "Used with TORPEDO entity type only."
            }
        ],
        "modifier2": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "110",
                "label": "Autonomous Control",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Close Range",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Expendable",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "121",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Light and Medium",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Long Range",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Medical Bed",
                "subtext": "Capability"
            },
            {
                "value": "119",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Medium Range",
                "subtext": "Capability"
            },
            {
                "value": "113",
                "label": "Mountain",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Multifunctional",
                "subtext": "Capability"
            },
            {
                "value": "102",
                "label": "Railroad/Railway",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Remotely Piloted",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Security Force Assistance",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Short Range",
                "subtext": "Capability"
            },
            {
                "value": "100",
                "label": "Airborne",
                "subtext": "Mobility"
            },
            {
                "value": "101",
                "label": "Bicycle Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "107",
                "label": "Fixed Wing",
                "subtext": "Mobility"
            },
            {
                "value": "109",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "108",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Ski",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tracked",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "Wheeled (Limited Cross Country)",
                "subtext": "Mobility"
            },
            {
                "value": "106",
                "label": "Wheeled X (Cross Country)",
                "subtext": "Mobility"
            },
            {
                "value": "01",
                "label": "Air Independent Propulsion",
                "subtext": "Ship Propulsion",
                "remarks": "Used with Submarine entity type only."
            },
            {
                "value": "03",
                "label": "Diesel - Type 1",
                "subtext": "Ship Propulsion",
                "remarks": "Used with Submarine entity type only."
            },
            {
                "value": "04",
                "label": "Diesel - Type 2",
                "subtext": "Ship Propulsion",
                "remarks": "Used with Submarine entity type only."
            },
            {
                "value": "05",
                "label": "Diesel - Type 3",
                "subtext": "Ship Propulsion",
                "remarks": "Used with Submarine entity type only."
            },
            {
                "value": "02",
                "label": "Diesel Electric, General",
                "subtext": "Ship Propulsion",
                "remarks": "Used with Submarine entity type only."
            },
            {
                "value": "07",
                "label": "Nuclear - Type 1",
                "subtext": "Ship Propulsion",
                "remarks": "Used with Submarine entity type only."
            },
            {
                "value": "08",
                "label": "Nuclear - Type 2",
                "subtext": "Ship Propulsion",
                "remarks": "Used with Submarine entity type only."
            },
            {
                "value": "09",
                "label": "Nuclear - Type 3",
                "subtext": "Ship Propulsion",
                "remarks": "Used with Submarine entity type only."
            },
            {
                "value": "10",
                "label": "Nuclear - Type 4",
                "subtext": "Ship Propulsion",
                "remarks": "Used with Submarine entity type only."
            },
            {
                "value": "11",
                "label": "Nuclear - Type 5",
                "subtext": "Ship Propulsion",
                "remarks": "Used with Submarine entity type only."
            },
            {
                "value": "12",
                "label": "Nuclear - Type 6",
                "subtext": "Ship Propulsion",
                "remarks": "Used with Submarine entity type only."
            },
            {
                "value": "13",
                "label": "Nuclear - Type 7",
                "subtext": "Ship Propulsion",
                "remarks": "Used with Submarine entity type only."
            },
            {
                "value": "06",
                "label": "Nuclear Powered, General",
                "subtext": "Ship Propulsion",
                "remarks": "Used with Submarine entity type only."
            }
        ]
    },
    {
        "value": "36",
        "label": "Mine warfare",
        "mainIcons": [
            {
                "value": "000000",
                "label": "Unspecified"
            },
            {
                "value": "110000",
                "label": "Sea Mine, General"
            },
            {
                "value": "110100",
                "label": "Sea Mine, Bottom"
            },
            {
                "value": "110200",
                "label": "Sea Mine, Moored"
            },
            {
                "value": "110300",
                "label": "Sea Mine, Floating"
            },
            {
                "value": "110400",
                "label": "Sea Mine, Rising"
            },
            {
                "value": "110500",
                "label": "Sea Mine, Other Position"
            },
            {
                "value": "110600",
                "label": "Kingfisher"
            },
            {
                "value": "110700",
                "label": "Small Object, Mine-Like"
            },
            {
                "value": "110800",
                "label": "Exercise Mine, General",
                "remarks": "Used with exercise frame only."
            },
            {
                "value": "110801",
                "label": "Exercise Mine, Bottom",
                "remarks": "Used with exercise frame only."
            },
            {
                "value": "110802",
                "label": "Exercise Mine, Moored",
                "remarks": "Used with exercise frame only."
            },
            {
                "value": "110803",
                "label": "Exercise Mine, Floating",
                "remarks": "Used with exercise frame only."
            },
            {
                "value": "110804",
                "label": "Exercise Mine, Rising",
                "remarks": "Used with exercise frame only."
            },
            {
                "value": "110900",
                "label": "Neutralized Mine, General"
            },
            {
                "value": "110901",
                "label": "Neutralized Mine, Bottom"
            },
            {
                "value": "110902",
                "label": "Neutralized Mine, Moored"
            },
            {
                "value": "110903",
                "label": "Neutralized Mine, Floating"
            },
            {
                "value": "110904",
                "label": "Neutralized Mine, Rising"
            },
            {
                "value": "110905",
                "label": "Neutralized Mine, Other Position"
            },
            {
                "value": "120000",
                "label": "Unexploded Ordnance"
            },
            {
                "value": "130000",
                "label": "Sea Mine Decoy"
            },
            {
                "value": "130100",
                "label": "Sea Mine Decoy, Bottom"
            },
            {
                "value": "130200",
                "label": "Sea Mine Decoy, Moored"
            },
            {
                "value": "140000",
                "label": "Mine-Like Contact (MILCO)",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "140100",
                "label": "MILCO - General"
            },
            {
                "value": "140101",
                "label": "MILCO - General, Confidence Level 1"
            },
            {
                "value": "140102",
                "label": "MILCO - General, Confidence Level 2"
            },
            {
                "value": "140103",
                "label": "MILCO - General, Confidence Level 3"
            },
            {
                "value": "140104",
                "label": "MILCO - General, Confidence Level 4"
            },
            {
                "value": "140105",
                "label": "MILCO - General, Confidence Level 5"
            },
            {
                "value": "140200",
                "label": "MILCO - Bottom"
            },
            {
                "value": "140201",
                "label": "MILCO - Bottom, Confidence Level 1"
            },
            {
                "value": "140202",
                "label": "MILCO - Bottom, Confidence Level 2"
            },
            {
                "value": "140203",
                "label": "MILCO - Bottom, Confidence Level 3"
            },
            {
                "value": "140204",
                "label": "MILCO - Bottom, Confidence Level 4"
            },
            {
                "value": "140205",
                "label": "MILCO - Bottom, Confidence Level 5"
            },
            {
                "value": "140300",
                "label": "MILCO - Moored"
            },
            {
                "value": "140301",
                "label": "MILCO - Moored, Confidence Level 1"
            },
            {
                "value": "140302",
                "label": "MILCO - Moored, Confidence Level 2"
            },
            {
                "value": "140303",
                "label": "MILCO - Moored, Confidence Level 3"
            },
            {
                "value": "140304",
                "label": "MILCO - Moored, Confidence Level 4"
            },
            {
                "value": "140305",
                "label": "MILCO - Moored, Confidence Level 5"
            },
            {
                "value": "140400",
                "label": "MILCO - Floating"
            },
            {
                "value": "140401",
                "label": "MILCO - Floating, Confidence Level 1"
            },
            {
                "value": "140402",
                "label": "MILCO - Floating, Confidence Level 2"
            },
            {
                "value": "140403",
                "label": "MILCO - Floating, Confidence Level 3"
            },
            {
                "value": "140404",
                "label": "MILCO - Floating, Confidence Level 4"
            },
            {
                "value": "140405",
                "label": "MILCO - Floating, Confidence Level 5"
            },
            {
                "value": "150000",
                "label": "Mine-Like Echo (MILEC), General"
            },
            {
                "value": "150100",
                "label": "Mine-Like Echo, Bottom"
            },
            {
                "value": "150200",
                "label": "Mine-Like Echo, Moored"
            },
            {
                "value": "150300",
                "label": "Mine-Like Echo, Floating"
            },
            {
                "value": "160000",
                "label": "Negative Reacquisition, General"
            },
            {
                "value": "160100",
                "label": "Negative Reacquisition, Bottom"
            },
            {
                "value": "160200",
                "label": "Negative Reacquisition, Moored"
            },
            {
                "value": "160300",
                "label": "Negative Reacquisition, Floating"
            },
            {
                "value": "170000",
                "label": "Obstructor"
            },
            {
                "value": "170100",
                "label": "Neutralized Obstructor"
            },
            {
                "value": "180000",
                "label": "General Mine Anchor"
            },
            {
                "value": "190000",
                "label": "Non-Mine Mine-Like Object (NMLO), General"
            },
            {
                "value": "190100",
                "label": "Non-Mine Mine-Like Object, Bottom"
            },
            {
                "value": "190200",
                "label": "Non-Mine Mine-Like Object, Moored"
            },
            {
                "value": "190300",
                "label": "Non-Mine Mine-Like Object, Floating"
            },
            {
                "value": "200000",
                "label": "Environmental Report Location"
            },
            {
                "value": "210000",
                "label": "Dive Report Location"
            }
        ],
        "modifier1": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "107",
                "label": "Armored",
                "subtext": "Capability"
            },
            {
                "value": "106",
                "label": "Attack or Attack/Strike",
                "subtext": "Capability"
            },
            {
                "value": "108",
                "label": "Ballistic Missile/Ballistic Missile Defense Shooter",
                "subtext": "Capability"
            },
            {
                "value": "109",
                "label": "Bridge/Bridging",
                "subtext": "Capability"
            },
            {
                "value": "110",
                "label": "Cargo",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Close Protection",
                "subtext": "Capability"
            },
            {
                "value": "121",
                "label": "Combat",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Command and Control",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Command Post Node",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Crowd and Riot Control",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "164",
                "label": "Directed Energy",
                "subtext": "Capability"
            },
            {
                "value": "166",
                "label": "Electromagnetic",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Explosive Ordnance Disposal",
                "subtext": "Capability"
            },
            {
                "value": "133",
                "label": "Guided Missile",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Intelligence Surveillance Reconnaissance",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Joint Network Node",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "126",
                "label": "Maintenance",
                "subtext": "Capability"
            },
            {
                "value": "127",
                "label": "Medevac/Medic/Medical",
                "subtext": "Capability"
            },
            {
                "value": "113",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "134",
                "label": "Other Guided Missile",
                "subtext": "Capability"
            },
            {
                "value": "135",
                "label": "Petroleum/Petroleum Oil and Lubricants",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Retransmission Site",
                "subtext": "Capability"
            },
            {
                "value": "128",
                "label": "Search and Rescue",
                "subtext": "Capability"
            },
            {
                "value": "129",
                "label": "Security",
                "subtext": "Capability"
            },
            {
                "value": "130",
                "label": "Sniper",
                "subtext": "Capability"
            },
            {
                "value": "131",
                "label": "Special Operations Forces",
                "subtext": "Capability"
            },
            {
                "value": "132",
                "label": "Special Weapons and Tactics (SWAT)",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Utility",
                "subtext": "Capability"
            },
            {
                "value": "136",
                "label": "Water",
                "subtext": "Capability"
            },
            {
                "value": "137",
                "label": "Weapon or Weapons",
                "subtext": "Capability"
            },
            {
                "value": "139",
                "label": "Biological",
                "subtext": "CBRN"
            },
            {
                "value": "138",
                "label": "Chemical",
                "subtext": "CBRN"
            },
            {
                "value": "142",
                "label": "Decontamination",
                "subtext": "CBRN"
            },
            {
                "value": "141",
                "label": "Nuclear",
                "subtext": "CBRN"
            },
            {
                "value": "140",
                "label": "Radiological",
                "subtext": "CBRN"
            },
            {
                "value": "145",
                "label": "Accident",
                "subtext": "Composite Loss or Incident Qualifier"
            },
            {
                "value": "146",
                "label": "Assassination",
                "subtext": "Crime"
            },
            {
                "value": "147",
                "label": "Execution",
                "subtext": "Crime"
            },
            {
                "value": "165",
                "label": "Hijacker",
                "subtext": "Crime"
            },
            {
                "value": "148",
                "label": "Kidnapping",
                "subtext": "Crime"
            },
            {
                "value": "149",
                "label": "Piracy",
                "subtext": "Crime"
            },
            {
                "value": "150",
                "label": "Rape",
                "subtext": "Crime"
            },
            {
                "value": "151",
                "label": "Antisubmarine Warfare",
                "subtext": "Mission Area"
            },
            {
                "value": "152",
                "label": "Escort",
                "subtext": "Mission Area"
            },
            {
                "value": "153",
                "label": "Mine Countermeasures",
                "subtext": "Mission Area"
            },
            {
                "value": "154",
                "label": "Mine Warfare",
                "subtext": "Mission Area",
                "remarks": "APP-06 uses 'MW'"
            },
            {
                "value": "155",
                "label": "Surface Warfare",
                "subtext": "Mission area"
            },
            {
                "value": "102",
                "label": "Fixed Wing",
                "subtext": "Mobility",
                "remarks": "Not used by USAF"
            },
            {
                "value": "101",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tilt-Rotor",
                "subtext": "Mobility"
            },
            {
                "value": "100",
                "label": "Unmanned Aircraft (UA)/ Unmanned Aerial Vehicle (UAV)/ Unmanned Aircraft System (UAS)/ Remote Piloted Vehicle (RPV)",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "VSTOL/VTOL or Helicopter Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "143",
                "label": "Civilian",
                "subtext": "Organization"
            },
            {
                "value": "144",
                "label": "Government Organization / Government Organization Member",
                "subtext": "Organization"
            },
            {
                "value": "163",
                "label": "Battalion",
                "subtext": "Support Level"
            },
            {
                "value": "119",
                "label": "Brigade",
                "subtext": "Support Level"
            },
            {
                "value": "156",
                "label": "Command",
                "subtext": "Support Level"
            },
            {
                "value": "157",
                "label": "Company",
                "subtext": "Support Level"
            },
            {
                "value": "158",
                "label": "Platoon/Detachment",
                "subtext": "Support Level"
            },
            {
                "value": "159",
                "label": "Regiment Group",
                "subtext": "Support Level"
            },
            {
                "value": "160",
                "label": "Section",
                "subtext": "Support Level"
            },
            {
                "value": "161",
                "label": "Squad",
                "subtext": "Support Level"
            },
            {
                "value": "162",
                "label": "Team/Crew",
                "subtext": "Support Level"
            }
        ],
        "modifier2": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "110",
                "label": "Autonomous Control",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Close Range",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Expendable",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "121",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Light and Medium",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Long Range",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Medical Bed",
                "subtext": "Capability"
            },
            {
                "value": "119",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Medium Range",
                "subtext": "Capability"
            },
            {
                "value": "113",
                "label": "Mountain",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Multifunctional",
                "subtext": "Capability"
            },
            {
                "value": "102",
                "label": "Railroad/Railway",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Remotely Piloted",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Security Force Assistance",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Short Range",
                "subtext": "Capability"
            },
            {
                "value": "100",
                "label": "Airborne",
                "subtext": "Mobility"
            },
            {
                "value": "101",
                "label": "Bicycle Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "107",
                "label": "Fixed Wing",
                "subtext": "Mobility"
            },
            {
                "value": "109",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "108",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Ski",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tracked",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "Wheeled (Limited Cross Country)",
                "subtext": "Mobility"
            },
            {
                "value": "106",
                "label": "Wheeled X (Cross Country)",
                "subtext": "Mobility"
            }
        ]
    },
    {
        "value": "40",
        "label": "Activity/Event",
        "mainIcons": [
            {
                "value": "000000",
                "label": "Unspecified"
            },
            {
                "value": "110000",
                "label": "Incident",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "110100",
                "label": "Criminal Activity Incident"
            },
            {
                "value": "110101",
                "label": "Arrest/Apprehend/Detain"
            },
            {
                "value": "110102",
                "label": "Arson"
            },
            {
                "value": "110103",
                "label": "Attempted Criminal Activity"
            },
            {
                "value": "110104",
                "label": "Drive-by Shooting"
            },
            {
                "value": "110106",
                "label": "Extortion"
            },
            {
                "value": "110107",
                "label": "Graffiti"
            },
            {
                "value": "110108",
                "label": "Killing"
            },
            {
                "value": "110109",
                "label": "Poisoning"
            },
            {
                "value": "110110",
                "label": "Civil Rioting"
            },
            {
                "value": "110111",
                "label": "Booby Trap"
            },
            {
                "value": "110113",
                "label": "Black Marketing"
            },
            {
                "value": "110114",
                "label": "Vandalism/Loot/Ransack/Plunder"
            },
            {
                "value": "110115",
                "label": "Jail Break"
            },
            {
                "value": "110116",
                "label": "Robbery"
            },
            {
                "value": "110117",
                "label": "Theft"
            },
            {
                "value": "110118",
                "label": "Burglary"
            },
            {
                "value": "110119",
                "label": "Smuggling"
            },
            {
                "value": "110120",
                "label": "Rock Throwing"
            },
            {
                "value": "110121",
                "label": "Dead Body"
            },
            {
                "value": "110122",
                "label": "Sabotage"
            },
            {
                "value": "110123",
                "label": "Suspicious Activity"
            },
            {
                "value": "110200",
                "label": "Bomb/Bombing"
            },
            {
                "value": "110201",
                "label": "Bomb Threat"
            },
            {
                "value": "110300",
                "label": "IED Event"
            },
            {
                "value": "110301",
                "label": "IED Explosion"
            },
            {
                "value": "110302",
                "label": "Premature IED Explosion"
            },
            {
                "value": "110303",
                "label": "IED Cache"
            },
            {
                "value": "110304",
                "label": "IED Suicide Bomber"
            },
            {
                "value": "110400",
                "label": "Shooting"
            },
            {
                "value": "110401",
                "label": "Sniping"
            },
            {
                "value": "110500",
                "label": "Illegal Drug Operation"
            },
            {
                "value": "110501",
                "label": "Trafficking"
            },
            {
                "value": "110502",
                "label": "Illegal Drug Lab"
            },
            {
                "value": "110600",
                "label": "Explosion"
            },
            {
                "value": "110601",
                "label": "Grenade Explosion"
            },
            {
                "value": "110602",
                "label": "Incendiary Explosion"
            },
            {
                "value": "110603",
                "label": "Mine Explosion"
            },
            {
                "value": "110604",
                "label": "Mortar Fire Explosion"
            },
            {
                "value": "110605",
                "label": "Rocket Explosion"
            },
            {
                "value": "110606",
                "label": "Bomb Explosion"
            },
            {
                "value": "110700",
                "label": "Home/House"
            },
            {
                "value": "120000",
                "label": "Civil Disturbance"
            },
            {
                "value": "120100",
                "label": "Demonstration"
            },
            {
                "value": "130000",
                "label": "Operation",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "130100",
                "label": "Patrolling"
            },
            {
                "value": "130200",
                "label": "Military Information Support Operation (MISO)"
            },
            {
                "value": "130201",
                "label": "TV and Radio Propaganda"
            },
            {
                "value": "130300",
                "label": "Foraging/Searching"
            },
            {
                "value": "130400",
                "label": "Recruitment",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "130401",
                "label": "Willing"
            },
            {
                "value": "130402",
                "label": "Unwilling/Coerced"
            },
            {
                "value": "130500",
                "label": "Mine Laying"
            },
            {
                "value": "130600",
                "label": "Spy"
            },
            {
                "value": "130700",
                "label": "Warrant Served"
            },
            {
                "value": "130800",
                "label": "Exfiltration"
            },
            {
                "value": "130900",
                "label": "Infiltration"
            },
            {
                "value": "131000",
                "label": "Meeting"
            },
            {
                "value": "131001",
                "label": "Polling Place/Election"
            },
            {
                "value": "131100",
                "label": "Raid on House"
            },
            {
                "value": "131200",
                "label": "Emergency Operation"
            },
            {
                "value": "131201",
                "label": "Emergency Collection Evacuation Point"
            },
            {
                "value": "131202",
                "label": "Emergency Food Distribution"
            },
            {
                "value": "131203",
                "label": "Emergency Incident Command Center"
            },
            {
                "value": "131204",
                "label": "Emergency Operations Center"
            },
            {
                "value": "131205",
                "label": "Emergency Public Information Center"
            },
            {
                "value": "131206",
                "label": "Emergency Shelter"
            },
            {
                "value": "131207",
                "label": "Emergency Staging Area"
            },
            {
                "value": "131208",
                "label": "Emergency Water Distribution Center"
            },
            {
                "value": "131300",
                "label": "Emergency Medical Operation"
            },
            {
                "value": "131301",
                "label": "EMT Station Location"
            },
            {
                "value": "131302",
                "label": "Health Department Facility"
            },
            {
                "value": "131303",
                "label": "Medical Facilities Outpatient"
            },
            {
                "value": "131304",
                "label": "Morgue"
            },
            {
                "value": "131305",
                "label": "Pharmacy"
            },
            {
                "value": "131306",
                "label": "Triage"
            },
            {
                "value": "131400",
                "label": "Fire Fighting Operation"
            },
            {
                "value": "131401",
                "label": "Fire Hydrant"
            },
            {
                "value": "131403",
                "label": "Other Water Supply Location"
            },
            {
                "value": "131500",
                "label": "Law Enforcement Operation"
            },
            {
                "value": "131501",
                "label": "Bureau of Alcohol, Tobacco, Firearms and Explosives (ATF) (Department of Justice)"
            },
            {
                "value": "131502",
                "label": "Border Patrol"
            },
            {
                "value": "131503",
                "label": "Customs Service"
            },
            {
                "value": "131504",
                "label": "Drug Enforcement Administration (DEA)"
            },
            {
                "value": "131505",
                "label": "Department of Justice (DOJ)"
            },
            {
                "value": "131506",
                "label": "Federal Bureau of Investigation (FBI)"
            },
            {
                "value": "131507",
                "label": "Police"
            },
            {
                "value": "131508",
                "label": "Prison"
            },
            {
                "value": "131509",
                "label": "United States Secret Service (USSS)"
            },
            {
                "value": "131510",
                "label": "Transportation Security Administration (TSA)"
            },
            {
                "value": "131511",
                "label": "Coast Guard"
            },
            {
                "value": "131512",
                "label": "US Marshals Service"
            },
            {
                "value": "131513",
                "label": "Internal Security Force"
            },
            {
                "value": "140000",
                "label": "Fire Event"
            },
            {
                "value": "140100",
                "label": "Fire Origin"
            },
            {
                "value": "140200",
                "label": "Smoke"
            },
            {
                "value": "140300",
                "label": "Hot Spot"
            },
            {
                "value": "140400",
                "label": "Non-Residential Fire"
            },
            {
                "value": "140500",
                "label": "Residential Fire"
            },
            {
                "value": "140600",
                "label": "School Fire"
            },
            {
                "value": "140700",
                "label": "Special Needs Fire"
            },
            {
                "value": "140800",
                "label": "WildFire"
            },
            {
                "value": "150000",
                "label": "Hazardous Materials",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "150100",
                "label": "Hazardous Materials Incident"
            },
            {
                "value": "150101",
                "label": "Chemical Agent"
            },
            {
                "value": "150102",
                "label": "Corrosive Material"
            },
            {
                "value": "150103",
                "label": "Hazardous when Wet"
            },
            {
                "value": "150104",
                "label": "Explosive Material"
            },
            {
                "value": "150105",
                "label": "Flammable Gas"
            },
            {
                "value": "150106",
                "label": "Flammable Liquid"
            },
            {
                "value": "150107",
                "label": "Flammable Solid"
            },
            {
                "value": "150108",
                "label": "Non-Flammable Gas"
            },
            {
                "value": "150109",
                "label": "Organic Peroxide"
            },
            {
                "value": "150110",
                "label": "Oxidizer"
            },
            {
                "value": "150111",
                "label": "Radioactive Material"
            },
            {
                "value": "150112",
                "label": "Spontaneously Combustible Material"
            },
            {
                "value": "150113",
                "label": "Toxic Gas"
            },
            {
                "value": "150114",
                "label": "Toxic Infectious Material"
            },
            {
                "value": "150115",
                "label": "Unexploded Ordnance"
            },
            {
                "value": "160000",
                "label": "Transportation Incident",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "160100",
                "label": "Air"
            },
            {
                "value": "160200",
                "label": "Marine"
            },
            {
                "value": "160300",
                "label": "Rail"
            },
            {
                "value": "160400",
                "label": "Vehicle"
            },
            {
                "value": "160500",
                "label": "Wheeled Vehicle Explosion"
            },
            {
                "value": "170000",
                "label": "Natural Event",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "170100",
                "label": "Geologic",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "170101",
                "label": "Aftershock"
            },
            {
                "value": "170102",
                "label": "Avalanche"
            },
            {
                "value": "170103",
                "label": "Earthquake Epicenter"
            },
            {
                "value": "170104",
                "label": "Landslide"
            },
            {
                "value": "170105",
                "label": "Subsidence"
            },
            {
                "value": "170106",
                "label": "Volcanic Eruption"
            },
            {
                "value": "170107",
                "label": "Volcanic Threat"
            },
            {
                "value": "170108",
                "label": "Cave Entrance"
            },
            {
                "value": "170200",
                "label": "Hydro-Meteorological",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "170201",
                "label": "Drought"
            },
            {
                "value": "170202",
                "label": "Flood"
            },
            {
                "value": "170203",
                "label": "Tsunami"
            },
            {
                "value": "170300",
                "label": "Infestation",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "170301",
                "label": "Bird"
            },
            {
                "value": "170302",
                "label": "Insect"
            },
            {
                "value": "170303",
                "label": "Microbial"
            },
            {
                "value": "170304",
                "label": "Reptile"
            },
            {
                "value": "170305",
                "label": "Rodent"
            },
            {
                "value": "180000",
                "label": "Individual",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "180100",
                "label": "Religious Leader"
            },
            {
                "value": "180200",
                "label": "Speaker"
            }
        ],
        "modifier1": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "107",
                "label": "Armored",
                "subtext": "Capability"
            },
            {
                "value": "106",
                "label": "Attack or Attack/Strike",
                "subtext": "Capability"
            },
            {
                "value": "108",
                "label": "Ballistic Missile/Ballistic Missile Defense Shooter",
                "subtext": "Capability"
            },
            {
                "value": "109",
                "label": "Bridge/Bridging",
                "subtext": "Capability"
            },
            {
                "value": "110",
                "label": "Cargo",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Close Protection",
                "subtext": "Capability"
            },
            {
                "value": "121",
                "label": "Combat",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Command and Control",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Command Post Node",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Crowd and Riot Control",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "164",
                "label": "Directed Energy",
                "subtext": "Capability"
            },
            {
                "value": "166",
                "label": "Electromagnetic",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Explosive Ordnance Disposal",
                "subtext": "Capability"
            },
            {
                "value": "133",
                "label": "Guided Missile",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Intelligence Surveillance Reconnaissance",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Joint Network Node",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "126",
                "label": "Maintenance",
                "subtext": "Capability"
            },
            {
                "value": "127",
                "label": "Medevac/Medic/Medical",
                "subtext": "Capability"
            },
            {
                "value": "113",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "134",
                "label": "Other Guided Missile",
                "subtext": "Capability"
            },
            {
                "value": "135",
                "label": "Petroleum/Petroleum Oil and Lubricants",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Retransmission Site",
                "subtext": "Capability"
            },
            {
                "value": "128",
                "label": "Search and Rescue",
                "subtext": "Capability"
            },
            {
                "value": "129",
                "label": "Security",
                "subtext": "Capability"
            },
            {
                "value": "130",
                "label": "Sniper",
                "subtext": "Capability"
            },
            {
                "value": "131",
                "label": "Special Operations Forces",
                "subtext": "Capability"
            },
            {
                "value": "132",
                "label": "Special Weapons and Tactics (SWAT)",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Utility",
                "subtext": "Capability"
            },
            {
                "value": "136",
                "label": "Water",
                "subtext": "Capability"
            },
            {
                "value": "137",
                "label": "Weapon or Weapons",
                "subtext": "Capability"
            },
            {
                "value": "139",
                "label": "Biological",
                "subtext": "CBRN"
            },
            {
                "value": "138",
                "label": "Chemical",
                "subtext": "CBRN"
            },
            {
                "value": "142",
                "label": "Decontamination",
                "subtext": "CBRN"
            },
            {
                "value": "141",
                "label": "Nuclear",
                "subtext": "CBRN"
            },
            {
                "value": "140",
                "label": "Radiological",
                "subtext": "CBRN"
            },
            {
                "value": "145",
                "label": "Accident",
                "subtext": "Composite Loss or Incident Qualifier"
            },
            {
                "value": "146",
                "label": "Assassination",
                "subtext": "Crime"
            },
            {
                "value": "147",
                "label": "Execution",
                "subtext": "Crime"
            },
            {
                "value": "165",
                "label": "Hijacker",
                "subtext": "Crime"
            },
            {
                "value": "148",
                "label": "Kidnapping",
                "subtext": "Crime"
            },
            {
                "value": "06",
                "label": "Murder",
                "subtext": "Crime"
            },
            {
                "value": "149",
                "label": "Piracy",
                "subtext": "Crime"
            },
            {
                "value": "10",
                "label": "Pirate",
                "subtext": "Crime"
            },
            {
                "value": "150",
                "label": "Rape",
                "subtext": "Crime"
            },
            {
                "value": "18",
                "label": "Theft",
                "subtext": "Crime"
            },
            {
                "value": "11",
                "label": "False",
                "subtext": "IED Category"
            },
            {
                "value": "12",
                "label": "Find",
                "subtext": "IED Category"
            },
            {
                "value": "13",
                "label": "Found and Cleared",
                "subtext": "IED Category"
            },
            {
                "value": "14",
                "label": "Hoax (Decoy)",
                "subtext": "IED Category"
            },
            {
                "value": "15",
                "label": "Attempted",
                "subtext": "Incident Qualifier"
            },
            {
                "value": "21",
                "label": "Eviction",
                "subtext": "Incident Qualifier"
            },
            {
                "value": "17",
                "label": "Incident",
                "subtext": "Incident Qualifier"
            },
            {
                "value": "22",
                "label": "Raid",
                "subtext": "Incident Qualifier"
            },
            {
                "value": "04",
                "label": "House-to-House",
                "subtext": "Military Information Support Operations"
            },
            {
                "value": "09",
                "label": "Written Military Information Support Operations",
                "subtext": "Military Information Support Operations"
            },
            {
                "value": "151",
                "label": "Antisubmarine Warfare",
                "subtext": "Mission Area"
            },
            {
                "value": "152",
                "label": "Escort",
                "subtext": "Mission Area"
            },
            {
                "value": "153",
                "label": "Mine Countermeasures",
                "subtext": "Mission Area"
            },
            {
                "value": "154",
                "label": "Mine Warfare",
                "subtext": "Mission Area",
                "remarks": "APP-06 uses 'MW'"
            },
            {
                "value": "155",
                "label": "Surface Warfare",
                "subtext": "Mission area"
            },
            {
                "value": "102",
                "label": "Fixed Wing",
                "subtext": "Mobility",
                "remarks": "Not used by USAF"
            },
            {
                "value": "101",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tilt-Rotor",
                "subtext": "Mobility"
            },
            {
                "value": "100",
                "label": "Unmanned Aircraft (UA)/ Unmanned Aerial Vehicle (UAV)/ Unmanned Aircraft System (UAS)/ Remote Piloted Vehicle (RPV)",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "VSTOL/VTOL or Helicopter Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "143",
                "label": "Civilian",
                "subtext": "Organization"
            },
            {
                "value": "144",
                "label": "Government Organization / Government Organization Member",
                "subtext": "Organization"
            },
            {
                "value": "163",
                "label": "Battalion",
                "subtext": "Support Level"
            },
            {
                "value": "119",
                "label": "Brigade",
                "subtext": "Support Level"
            },
            {
                "value": "156",
                "label": "Command",
                "subtext": "Support Level"
            },
            {
                "value": "157",
                "label": "Company",
                "subtext": "Support Level"
            },
            {
                "value": "158",
                "label": "Platoon/Detachment",
                "subtext": "Support Level"
            },
            {
                "value": "159",
                "label": "Regiment Group",
                "subtext": "Support Level"
            },
            {
                "value": "160",
                "label": "Section",
                "subtext": "Support Level"
            },
            {
                "value": "161",
                "label": "Squad",
                "subtext": "Support Level"
            },
            {
                "value": "162",
                "label": "Team/Crew",
                "subtext": "Support Level"
            }
        ],
        "modifier2": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "110",
                "label": "Autonomous Control",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Close Range",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Expendable",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "121",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Light and Medium",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Long Range",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Medical Bed",
                "subtext": "Capability"
            },
            {
                "value": "119",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Medium Range",
                "subtext": "Capability"
            },
            {
                "value": "113",
                "label": "Mountain",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Multifunctional",
                "subtext": "Capability"
            },
            {
                "value": "102",
                "label": "Railroad/Railway",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Remotely Piloted",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Security Force Assistance",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Short Range",
                "subtext": "Capability"
            },
            {
                "value": "100",
                "label": "Airborne",
                "subtext": "Mobility"
            },
            {
                "value": "101",
                "label": "Bicycle Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "107",
                "label": "Fixed Wing",
                "subtext": "Mobility"
            },
            {
                "value": "109",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "108",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Ski",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tracked",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "Wheeled (Limited Cross Country)",
                "subtext": "Mobility"
            },
            {
                "value": "106",
                "label": "Wheeled X (Cross Country)",
                "subtext": "Mobility"
            }
        ]
    },
    {
        "value": "50",
        "label": "Signals Intelligence - Space",
        "mainIcons": [
            {
                "value": "000000",
                "label": "Unspecified"
            }
        ],
        "modifier1": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "107",
                "label": "Armored",
                "subtext": "Capability"
            },
            {
                "value": "106",
                "label": "Attack or Attack/Strike",
                "subtext": "Capability"
            },
            {
                "value": "108",
                "label": "Ballistic Missile/Ballistic Missile Defense Shooter",
                "subtext": "Capability"
            },
            {
                "value": "109",
                "label": "Bridge/Bridging",
                "subtext": "Capability"
            },
            {
                "value": "110",
                "label": "Cargo",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Close Protection",
                "subtext": "Capability"
            },
            {
                "value": "121",
                "label": "Combat",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Command and Control",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Command Post Node",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Crowd and Riot Control",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "164",
                "label": "Directed Energy",
                "subtext": "Capability"
            },
            {
                "value": "166",
                "label": "Electromagnetic",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Explosive Ordnance Disposal",
                "subtext": "Capability"
            },
            {
                "value": "133",
                "label": "Guided Missile",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Intelligence Surveillance Reconnaissance",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Joint Network Node",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "126",
                "label": "Maintenance",
                "subtext": "Capability"
            },
            {
                "value": "127",
                "label": "Medevac/Medic/Medical",
                "subtext": "Capability"
            },
            {
                "value": "113",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "134",
                "label": "Other Guided Missile",
                "subtext": "Capability"
            },
            {
                "value": "135",
                "label": "Petroleum/Petroleum Oil and Lubricants",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Retransmission Site",
                "subtext": "Capability"
            },
            {
                "value": "128",
                "label": "Search and Rescue",
                "subtext": "Capability"
            },
            {
                "value": "129",
                "label": "Security",
                "subtext": "Capability"
            },
            {
                "value": "130",
                "label": "Sniper",
                "subtext": "Capability"
            },
            {
                "value": "131",
                "label": "Special Operations Forces",
                "subtext": "Capability"
            },
            {
                "value": "132",
                "label": "Special Weapons and Tactics (SWAT)",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Utility",
                "subtext": "Capability"
            },
            {
                "value": "136",
                "label": "Water",
                "subtext": "Capability"
            },
            {
                "value": "137",
                "label": "Weapon or Weapons",
                "subtext": "Capability"
            },
            {
                "value": "139",
                "label": "Biological",
                "subtext": "CBRN"
            },
            {
                "value": "138",
                "label": "Chemical",
                "subtext": "CBRN"
            },
            {
                "value": "142",
                "label": "Decontamination",
                "subtext": "CBRN"
            },
            {
                "value": "141",
                "label": "Nuclear",
                "subtext": "CBRN"
            },
            {
                "value": "140",
                "label": "Radiological",
                "subtext": "CBRN"
            },
            {
                "value": "145",
                "label": "Accident",
                "subtext": "Composite Loss or Incident Qualifier"
            },
            {
                "value": "146",
                "label": "Assassination",
                "subtext": "Crime"
            },
            {
                "value": "147",
                "label": "Execution",
                "subtext": "Crime"
            },
            {
                "value": "165",
                "label": "Hijacker",
                "subtext": "Crime"
            },
            {
                "value": "148",
                "label": "Kidnapping",
                "subtext": "Crime"
            },
            {
                "value": "149",
                "label": "Piracy",
                "subtext": "Crime"
            },
            {
                "value": "150",
                "label": "Rape",
                "subtext": "Crime"
            },
            {
                "value": "151",
                "label": "Antisubmarine Warfare",
                "subtext": "Mission Area"
            },
            {
                "value": "152",
                "label": "Escort",
                "subtext": "Mission Area"
            },
            {
                "value": "153",
                "label": "Mine Countermeasures",
                "subtext": "Mission Area"
            },
            {
                "value": "154",
                "label": "Mine Warfare",
                "subtext": "Mission Area",
                "remarks": "APP-06 uses 'MW'"
            },
            {
                "value": "155",
                "label": "Surface Warfare",
                "subtext": "Mission area"
            },
            {
                "value": "102",
                "label": "Fixed Wing",
                "subtext": "Mobility",
                "remarks": "Not used by USAF"
            },
            {
                "value": "101",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tilt-Rotor",
                "subtext": "Mobility"
            },
            {
                "value": "100",
                "label": "Unmanned Aircraft (UA)/ Unmanned Aerial Vehicle (UAV)/ Unmanned Aircraft System (UAS)/ Remote Piloted Vehicle (RPV)",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "VSTOL/VTOL or Helicopter Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "143",
                "label": "Civilian",
                "subtext": "Organization"
            },
            {
                "value": "144",
                "label": "Government Organization / Government Organization Member",
                "subtext": "Organization"
            },
            {
                "value": "163",
                "label": "Battalion",
                "subtext": "Support Level"
            },
            {
                "value": "119",
                "label": "Brigade",
                "subtext": "Support Level"
            },
            {
                "value": "156",
                "label": "Command",
                "subtext": "Support Level"
            },
            {
                "value": "157",
                "label": "Company",
                "subtext": "Support Level"
            },
            {
                "value": "158",
                "label": "Platoon/Detachment",
                "subtext": "Support Level"
            },
            {
                "value": "159",
                "label": "Regiment Group",
                "subtext": "Support Level"
            },
            {
                "value": "160",
                "label": "Section",
                "subtext": "Support Level"
            },
            {
                "value": "161",
                "label": "Squad",
                "subtext": "Support Level"
            },
            {
                "value": "162",
                "label": "Team/Crew",
                "subtext": "Support Level"
            }
        ],
        "modifier2": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "110",
                "label": "Autonomous Control",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Close Range",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Expendable",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "121",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Light and Medium",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Long Range",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Medical Bed",
                "subtext": "Capability"
            },
            {
                "value": "119",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Medium Range",
                "subtext": "Capability"
            },
            {
                "value": "113",
                "label": "Mountain",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Multifunctional",
                "subtext": "Capability"
            },
            {
                "value": "102",
                "label": "Railroad/Railway",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Remotely Piloted",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Security Force Assistance",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Short Range",
                "subtext": "Capability"
            },
            {
                "value": "100",
                "label": "Airborne",
                "subtext": "Mobility"
            },
            {
                "value": "101",
                "label": "Bicycle Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "107",
                "label": "Fixed Wing",
                "subtext": "Mobility"
            },
            {
                "value": "109",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "108",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Ski",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tracked",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "Wheeled (Limited Cross Country)",
                "subtext": "Mobility"
            },
            {
                "value": "106",
                "label": "Wheeled X (Cross Country)",
                "subtext": "Mobility"
            }
        ]
    },
    {
        "value": "51",
        "label": "Signals Intelligence - Air",
        "mainIcons": [
            {
                "value": "000000",
                "label": "Unspecified"
            }
        ],
        "modifier1": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "107",
                "label": "Armored",
                "subtext": "Capability"
            },
            {
                "value": "106",
                "label": "Attack or Attack/Strike",
                "subtext": "Capability"
            },
            {
                "value": "108",
                "label": "Ballistic Missile/Ballistic Missile Defense Shooter",
                "subtext": "Capability"
            },
            {
                "value": "109",
                "label": "Bridge/Bridging",
                "subtext": "Capability"
            },
            {
                "value": "110",
                "label": "Cargo",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Close Protection",
                "subtext": "Capability"
            },
            {
                "value": "121",
                "label": "Combat",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Command and Control",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Command Post Node",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Crowd and Riot Control",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "164",
                "label": "Directed Energy",
                "subtext": "Capability"
            },
            {
                "value": "166",
                "label": "Electromagnetic",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Explosive Ordnance Disposal",
                "subtext": "Capability"
            },
            {
                "value": "133",
                "label": "Guided Missile",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Intelligence Surveillance Reconnaissance",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Joint Network Node",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "126",
                "label": "Maintenance",
                "subtext": "Capability"
            },
            {
                "value": "127",
                "label": "Medevac/Medic/Medical",
                "subtext": "Capability"
            },
            {
                "value": "113",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "134",
                "label": "Other Guided Missile",
                "subtext": "Capability"
            },
            {
                "value": "135",
                "label": "Petroleum/Petroleum Oil and Lubricants",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Retransmission Site",
                "subtext": "Capability"
            },
            {
                "value": "128",
                "label": "Search and Rescue",
                "subtext": "Capability"
            },
            {
                "value": "129",
                "label": "Security",
                "subtext": "Capability"
            },
            {
                "value": "130",
                "label": "Sniper",
                "subtext": "Capability"
            },
            {
                "value": "131",
                "label": "Special Operations Forces",
                "subtext": "Capability"
            },
            {
                "value": "132",
                "label": "Special Weapons and Tactics (SWAT)",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Utility",
                "subtext": "Capability"
            },
            {
                "value": "136",
                "label": "Water",
                "subtext": "Capability"
            },
            {
                "value": "137",
                "label": "Weapon or Weapons",
                "subtext": "Capability"
            },
            {
                "value": "139",
                "label": "Biological",
                "subtext": "CBRN"
            },
            {
                "value": "138",
                "label": "Chemical",
                "subtext": "CBRN"
            },
            {
                "value": "142",
                "label": "Decontamination",
                "subtext": "CBRN"
            },
            {
                "value": "141",
                "label": "Nuclear",
                "subtext": "CBRN"
            },
            {
                "value": "140",
                "label": "Radiological",
                "subtext": "CBRN"
            },
            {
                "value": "145",
                "label": "Accident",
                "subtext": "Composite Loss or Incident Qualifier"
            },
            {
                "value": "146",
                "label": "Assassination",
                "subtext": "Crime"
            },
            {
                "value": "147",
                "label": "Execution",
                "subtext": "Crime"
            },
            {
                "value": "165",
                "label": "Hijacker",
                "subtext": "Crime"
            },
            {
                "value": "148",
                "label": "Kidnapping",
                "subtext": "Crime"
            },
            {
                "value": "149",
                "label": "Piracy",
                "subtext": "Crime"
            },
            {
                "value": "150",
                "label": "Rape",
                "subtext": "Crime"
            },
            {
                "value": "151",
                "label": "Antisubmarine Warfare",
                "subtext": "Mission Area"
            },
            {
                "value": "152",
                "label": "Escort",
                "subtext": "Mission Area"
            },
            {
                "value": "153",
                "label": "Mine Countermeasures",
                "subtext": "Mission Area"
            },
            {
                "value": "154",
                "label": "Mine Warfare",
                "subtext": "Mission Area",
                "remarks": "APP-06 uses 'MW'"
            },
            {
                "value": "155",
                "label": "Surface Warfare",
                "subtext": "Mission area"
            },
            {
                "value": "102",
                "label": "Fixed Wing",
                "subtext": "Mobility",
                "remarks": "Not used by USAF"
            },
            {
                "value": "101",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tilt-Rotor",
                "subtext": "Mobility"
            },
            {
                "value": "100",
                "label": "Unmanned Aircraft (UA)/ Unmanned Aerial Vehicle (UAV)/ Unmanned Aircraft System (UAS)/ Remote Piloted Vehicle (RPV)",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "VSTOL/VTOL or Helicopter Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "143",
                "label": "Civilian",
                "subtext": "Organization"
            },
            {
                "value": "144",
                "label": "Government Organization / Government Organization Member",
                "subtext": "Organization"
            },
            {
                "value": "163",
                "label": "Battalion",
                "subtext": "Support Level"
            },
            {
                "value": "119",
                "label": "Brigade",
                "subtext": "Support Level"
            },
            {
                "value": "156",
                "label": "Command",
                "subtext": "Support Level"
            },
            {
                "value": "157",
                "label": "Company",
                "subtext": "Support Level"
            },
            {
                "value": "158",
                "label": "Platoon/Detachment",
                "subtext": "Support Level"
            },
            {
                "value": "159",
                "label": "Regiment Group",
                "subtext": "Support Level"
            },
            {
                "value": "160",
                "label": "Section",
                "subtext": "Support Level"
            },
            {
                "value": "161",
                "label": "Squad",
                "subtext": "Support Level"
            },
            {
                "value": "162",
                "label": "Team/Crew",
                "subtext": "Support Level"
            }
        ],
        "modifier2": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "110",
                "label": "Autonomous Control",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Close Range",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Expendable",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "121",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Light and Medium",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Long Range",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Medical Bed",
                "subtext": "Capability"
            },
            {
                "value": "119",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Medium Range",
                "subtext": "Capability"
            },
            {
                "value": "113",
                "label": "Mountain",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Multifunctional",
                "subtext": "Capability"
            },
            {
                "value": "102",
                "label": "Railroad/Railway",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Remotely Piloted",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Security Force Assistance",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Short Range",
                "subtext": "Capability"
            },
            {
                "value": "100",
                "label": "Airborne",
                "subtext": "Mobility"
            },
            {
                "value": "101",
                "label": "Bicycle Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "107",
                "label": "Fixed Wing",
                "subtext": "Mobility"
            },
            {
                "value": "109",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "108",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Ski",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tracked",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "Wheeled (Limited Cross Country)",
                "subtext": "Mobility"
            },
            {
                "value": "106",
                "label": "Wheeled X (Cross Country)",
                "subtext": "Mobility"
            }
        ]
    },
    {
        "value": "52",
        "label": "Signals Intelligence - Land",
        "mainIcons": [
            {
                "value": "000000",
                "label": "Unspecified"
            }
        ],
        "modifier1": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "107",
                "label": "Armored",
                "subtext": "Capability"
            },
            {
                "value": "106",
                "label": "Attack or Attack/Strike",
                "subtext": "Capability"
            },
            {
                "value": "108",
                "label": "Ballistic Missile/Ballistic Missile Defense Shooter",
                "subtext": "Capability"
            },
            {
                "value": "109",
                "label": "Bridge/Bridging",
                "subtext": "Capability"
            },
            {
                "value": "110",
                "label": "Cargo",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Close Protection",
                "subtext": "Capability"
            },
            {
                "value": "121",
                "label": "Combat",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Command and Control",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Command Post Node",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Crowd and Riot Control",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "164",
                "label": "Directed Energy",
                "subtext": "Capability"
            },
            {
                "value": "166",
                "label": "Electromagnetic",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Explosive Ordnance Disposal",
                "subtext": "Capability"
            },
            {
                "value": "133",
                "label": "Guided Missile",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Intelligence Surveillance Reconnaissance",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Joint Network Node",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "126",
                "label": "Maintenance",
                "subtext": "Capability"
            },
            {
                "value": "127",
                "label": "Medevac/Medic/Medical",
                "subtext": "Capability"
            },
            {
                "value": "113",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "134",
                "label": "Other Guided Missile",
                "subtext": "Capability"
            },
            {
                "value": "135",
                "label": "Petroleum/Petroleum Oil and Lubricants",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Retransmission Site",
                "subtext": "Capability"
            },
            {
                "value": "128",
                "label": "Search and Rescue",
                "subtext": "Capability"
            },
            {
                "value": "129",
                "label": "Security",
                "subtext": "Capability"
            },
            {
                "value": "130",
                "label": "Sniper",
                "subtext": "Capability"
            },
            {
                "value": "131",
                "label": "Special Operations Forces",
                "subtext": "Capability"
            },
            {
                "value": "132",
                "label": "Special Weapons and Tactics (SWAT)",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Utility",
                "subtext": "Capability"
            },
            {
                "value": "136",
                "label": "Water",
                "subtext": "Capability"
            },
            {
                "value": "137",
                "label": "Weapon or Weapons",
                "subtext": "Capability"
            },
            {
                "value": "139",
                "label": "Biological",
                "subtext": "CBRN"
            },
            {
                "value": "138",
                "label": "Chemical",
                "subtext": "CBRN"
            },
            {
                "value": "142",
                "label": "Decontamination",
                "subtext": "CBRN"
            },
            {
                "value": "141",
                "label": "Nuclear",
                "subtext": "CBRN"
            },
            {
                "value": "140",
                "label": "Radiological",
                "subtext": "CBRN"
            },
            {
                "value": "145",
                "label": "Accident",
                "subtext": "Composite Loss or Incident Qualifier"
            },
            {
                "value": "146",
                "label": "Assassination",
                "subtext": "Crime"
            },
            {
                "value": "147",
                "label": "Execution",
                "subtext": "Crime"
            },
            {
                "value": "165",
                "label": "Hijacker",
                "subtext": "Crime"
            },
            {
                "value": "148",
                "label": "Kidnapping",
                "subtext": "Crime"
            },
            {
                "value": "149",
                "label": "Piracy",
                "subtext": "Crime"
            },
            {
                "value": "150",
                "label": "Rape",
                "subtext": "Crime"
            },
            {
                "value": "151",
                "label": "Antisubmarine Warfare",
                "subtext": "Mission Area"
            },
            {
                "value": "152",
                "label": "Escort",
                "subtext": "Mission Area"
            },
            {
                "value": "153",
                "label": "Mine Countermeasures",
                "subtext": "Mission Area"
            },
            {
                "value": "154",
                "label": "Mine Warfare",
                "subtext": "Mission Area",
                "remarks": "APP-06 uses 'MW'"
            },
            {
                "value": "155",
                "label": "Surface Warfare",
                "subtext": "Mission area"
            },
            {
                "value": "102",
                "label": "Fixed Wing",
                "subtext": "Mobility",
                "remarks": "Not used by USAF"
            },
            {
                "value": "101",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tilt-Rotor",
                "subtext": "Mobility"
            },
            {
                "value": "100",
                "label": "Unmanned Aircraft (UA)/ Unmanned Aerial Vehicle (UAV)/ Unmanned Aircraft System (UAS)/ Remote Piloted Vehicle (RPV)",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "VSTOL/VTOL or Helicopter Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "143",
                "label": "Civilian",
                "subtext": "Organization"
            },
            {
                "value": "144",
                "label": "Government Organization / Government Organization Member",
                "subtext": "Organization"
            },
            {
                "value": "163",
                "label": "Battalion",
                "subtext": "Support Level"
            },
            {
                "value": "119",
                "label": "Brigade",
                "subtext": "Support Level"
            },
            {
                "value": "156",
                "label": "Command",
                "subtext": "Support Level"
            },
            {
                "value": "157",
                "label": "Company",
                "subtext": "Support Level"
            },
            {
                "value": "158",
                "label": "Platoon/Detachment",
                "subtext": "Support Level"
            },
            {
                "value": "159",
                "label": "Regiment Group",
                "subtext": "Support Level"
            },
            {
                "value": "160",
                "label": "Section",
                "subtext": "Support Level"
            },
            {
                "value": "161",
                "label": "Squad",
                "subtext": "Support Level"
            },
            {
                "value": "162",
                "label": "Team/Crew",
                "subtext": "Support Level"
            }
        ],
        "modifier2": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "110",
                "label": "Autonomous Control",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Close Range",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Expendable",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "121",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Light and Medium",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Long Range",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Medical Bed",
                "subtext": "Capability"
            },
            {
                "value": "119",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Medium Range",
                "subtext": "Capability"
            },
            {
                "value": "113",
                "label": "Mountain",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Multifunctional",
                "subtext": "Capability"
            },
            {
                "value": "102",
                "label": "Railroad/Railway",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Remotely Piloted",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Security Force Assistance",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Short Range",
                "subtext": "Capability"
            },
            {
                "value": "100",
                "label": "Airborne",
                "subtext": "Mobility"
            },
            {
                "value": "101",
                "label": "Bicycle Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "107",
                "label": "Fixed Wing",
                "subtext": "Mobility"
            },
            {
                "value": "109",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "108",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Ski",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tracked",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "Wheeled (Limited Cross Country)",
                "subtext": "Mobility"
            },
            {
                "value": "106",
                "label": "Wheeled X (Cross Country)",
                "subtext": "Mobility"
            }
        ]
    },
    {
        "value": "53",
        "label": "Signals Intelligence - Surface",
        "mainIcons": [
            {
                "value": "000000",
                "label": "Unspecified"
            }
        ],
        "modifier1": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "107",
                "label": "Armored",
                "subtext": "Capability"
            },
            {
                "value": "106",
                "label": "Attack or Attack/Strike",
                "subtext": "Capability"
            },
            {
                "value": "108",
                "label": "Ballistic Missile/Ballistic Missile Defense Shooter",
                "subtext": "Capability"
            },
            {
                "value": "109",
                "label": "Bridge/Bridging",
                "subtext": "Capability"
            },
            {
                "value": "110",
                "label": "Cargo",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Close Protection",
                "subtext": "Capability"
            },
            {
                "value": "121",
                "label": "Combat",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Command and Control",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Command Post Node",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Crowd and Riot Control",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "164",
                "label": "Directed Energy",
                "subtext": "Capability"
            },
            {
                "value": "166",
                "label": "Electromagnetic",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Explosive Ordnance Disposal",
                "subtext": "Capability"
            },
            {
                "value": "133",
                "label": "Guided Missile",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Intelligence Surveillance Reconnaissance",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Joint Network Node",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "126",
                "label": "Maintenance",
                "subtext": "Capability"
            },
            {
                "value": "127",
                "label": "Medevac/Medic/Medical",
                "subtext": "Capability"
            },
            {
                "value": "113",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "134",
                "label": "Other Guided Missile",
                "subtext": "Capability"
            },
            {
                "value": "135",
                "label": "Petroleum/Petroleum Oil and Lubricants",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Retransmission Site",
                "subtext": "Capability"
            },
            {
                "value": "128",
                "label": "Search and Rescue",
                "subtext": "Capability"
            },
            {
                "value": "129",
                "label": "Security",
                "subtext": "Capability"
            },
            {
                "value": "130",
                "label": "Sniper",
                "subtext": "Capability"
            },
            {
                "value": "131",
                "label": "Special Operations Forces",
                "subtext": "Capability"
            },
            {
                "value": "132",
                "label": "Special Weapons and Tactics (SWAT)",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Utility",
                "subtext": "Capability"
            },
            {
                "value": "136",
                "label": "Water",
                "subtext": "Capability"
            },
            {
                "value": "137",
                "label": "Weapon or Weapons",
                "subtext": "Capability"
            },
            {
                "value": "139",
                "label": "Biological",
                "subtext": "CBRN"
            },
            {
                "value": "138",
                "label": "Chemical",
                "subtext": "CBRN"
            },
            {
                "value": "142",
                "label": "Decontamination",
                "subtext": "CBRN"
            },
            {
                "value": "141",
                "label": "Nuclear",
                "subtext": "CBRN"
            },
            {
                "value": "140",
                "label": "Radiological",
                "subtext": "CBRN"
            },
            {
                "value": "145",
                "label": "Accident",
                "subtext": "Composite Loss or Incident Qualifier"
            },
            {
                "value": "146",
                "label": "Assassination",
                "subtext": "Crime"
            },
            {
                "value": "147",
                "label": "Execution",
                "subtext": "Crime"
            },
            {
                "value": "165",
                "label": "Hijacker",
                "subtext": "Crime"
            },
            {
                "value": "148",
                "label": "Kidnapping",
                "subtext": "Crime"
            },
            {
                "value": "149",
                "label": "Piracy",
                "subtext": "Crime"
            },
            {
                "value": "150",
                "label": "Rape",
                "subtext": "Crime"
            },
            {
                "value": "151",
                "label": "Antisubmarine Warfare",
                "subtext": "Mission Area"
            },
            {
                "value": "152",
                "label": "Escort",
                "subtext": "Mission Area"
            },
            {
                "value": "153",
                "label": "Mine Countermeasures",
                "subtext": "Mission Area"
            },
            {
                "value": "154",
                "label": "Mine Warfare",
                "subtext": "Mission Area",
                "remarks": "APP-06 uses 'MW'"
            },
            {
                "value": "155",
                "label": "Surface Warfare",
                "subtext": "Mission area"
            },
            {
                "value": "102",
                "label": "Fixed Wing",
                "subtext": "Mobility",
                "remarks": "Not used by USAF"
            },
            {
                "value": "101",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tilt-Rotor",
                "subtext": "Mobility"
            },
            {
                "value": "100",
                "label": "Unmanned Aircraft (UA)/ Unmanned Aerial Vehicle (UAV)/ Unmanned Aircraft System (UAS)/ Remote Piloted Vehicle (RPV)",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "VSTOL/VTOL or Helicopter Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "143",
                "label": "Civilian",
                "subtext": "Organization"
            },
            {
                "value": "144",
                "label": "Government Organization / Government Organization Member",
                "subtext": "Organization"
            },
            {
                "value": "163",
                "label": "Battalion",
                "subtext": "Support Level"
            },
            {
                "value": "119",
                "label": "Brigade",
                "subtext": "Support Level"
            },
            {
                "value": "156",
                "label": "Command",
                "subtext": "Support Level"
            },
            {
                "value": "157",
                "label": "Company",
                "subtext": "Support Level"
            },
            {
                "value": "158",
                "label": "Platoon/Detachment",
                "subtext": "Support Level"
            },
            {
                "value": "159",
                "label": "Regiment Group",
                "subtext": "Support Level"
            },
            {
                "value": "160",
                "label": "Section",
                "subtext": "Support Level"
            },
            {
                "value": "161",
                "label": "Squad",
                "subtext": "Support Level"
            },
            {
                "value": "162",
                "label": "Team/Crew",
                "subtext": "Support Level"
            }
        ],
        "modifier2": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "110",
                "label": "Autonomous Control",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Close Range",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Expendable",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "121",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Light and Medium",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Long Range",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Medical Bed",
                "subtext": "Capability"
            },
            {
                "value": "119",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Medium Range",
                "subtext": "Capability"
            },
            {
                "value": "113",
                "label": "Mountain",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Multifunctional",
                "subtext": "Capability"
            },
            {
                "value": "102",
                "label": "Railroad/Railway",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Remotely Piloted",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Security Force Assistance",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Short Range",
                "subtext": "Capability"
            },
            {
                "value": "100",
                "label": "Airborne",
                "subtext": "Mobility"
            },
            {
                "value": "101",
                "label": "Bicycle Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "107",
                "label": "Fixed Wing",
                "subtext": "Mobility"
            },
            {
                "value": "109",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "108",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Ski",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tracked",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "Wheeled (Limited Cross Country)",
                "subtext": "Mobility"
            },
            {
                "value": "106",
                "label": "Wheeled X (Cross Country)",
                "subtext": "Mobility"
            }
        ]
    },
    {
        "value": "54",
        "label": "Signals Intelligence - Subsurface",
        "mainIcons": [
            {
                "value": "000000",
                "label": "Unspecified"
            }
        ],
        "modifier1": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "107",
                "label": "Armored",
                "subtext": "Capability"
            },
            {
                "value": "106",
                "label": "Attack or Attack/Strike",
                "subtext": "Capability"
            },
            {
                "value": "108",
                "label": "Ballistic Missile/Ballistic Missile Defense Shooter",
                "subtext": "Capability"
            },
            {
                "value": "109",
                "label": "Bridge/Bridging",
                "subtext": "Capability"
            },
            {
                "value": "110",
                "label": "Cargo",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Close Protection",
                "subtext": "Capability"
            },
            {
                "value": "121",
                "label": "Combat",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Command and Control",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Command Post Node",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Crowd and Riot Control",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "164",
                "label": "Directed Energy",
                "subtext": "Capability"
            },
            {
                "value": "166",
                "label": "Electromagnetic",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Explosive Ordnance Disposal",
                "subtext": "Capability"
            },
            {
                "value": "133",
                "label": "Guided Missile",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Intelligence Surveillance Reconnaissance",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Joint Network Node",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "126",
                "label": "Maintenance",
                "subtext": "Capability"
            },
            {
                "value": "127",
                "label": "Medevac/Medic/Medical",
                "subtext": "Capability"
            },
            {
                "value": "113",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "134",
                "label": "Other Guided Missile",
                "subtext": "Capability"
            },
            {
                "value": "135",
                "label": "Petroleum/Petroleum Oil and Lubricants",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Retransmission Site",
                "subtext": "Capability"
            },
            {
                "value": "128",
                "label": "Search and Rescue",
                "subtext": "Capability"
            },
            {
                "value": "129",
                "label": "Security",
                "subtext": "Capability"
            },
            {
                "value": "130",
                "label": "Sniper",
                "subtext": "Capability"
            },
            {
                "value": "131",
                "label": "Special Operations Forces",
                "subtext": "Capability"
            },
            {
                "value": "132",
                "label": "Special Weapons and Tactics (SWAT)",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Utility",
                "subtext": "Capability"
            },
            {
                "value": "136",
                "label": "Water",
                "subtext": "Capability"
            },
            {
                "value": "137",
                "label": "Weapon or Weapons",
                "subtext": "Capability"
            },
            {
                "value": "139",
                "label": "Biological",
                "subtext": "CBRN"
            },
            {
                "value": "138",
                "label": "Chemical",
                "subtext": "CBRN"
            },
            {
                "value": "142",
                "label": "Decontamination",
                "subtext": "CBRN"
            },
            {
                "value": "141",
                "label": "Nuclear",
                "subtext": "CBRN"
            },
            {
                "value": "140",
                "label": "Radiological",
                "subtext": "CBRN"
            },
            {
                "value": "145",
                "label": "Accident",
                "subtext": "Composite Loss or Incident Qualifier"
            },
            {
                "value": "146",
                "label": "Assassination",
                "subtext": "Crime"
            },
            {
                "value": "147",
                "label": "Execution",
                "subtext": "Crime"
            },
            {
                "value": "165",
                "label": "Hijacker",
                "subtext": "Crime"
            },
            {
                "value": "148",
                "label": "Kidnapping",
                "subtext": "Crime"
            },
            {
                "value": "149",
                "label": "Piracy",
                "subtext": "Crime"
            },
            {
                "value": "150",
                "label": "Rape",
                "subtext": "Crime"
            },
            {
                "value": "151",
                "label": "Antisubmarine Warfare",
                "subtext": "Mission Area"
            },
            {
                "value": "152",
                "label": "Escort",
                "subtext": "Mission Area"
            },
            {
                "value": "153",
                "label": "Mine Countermeasures",
                "subtext": "Mission Area"
            },
            {
                "value": "154",
                "label": "Mine Warfare",
                "subtext": "Mission Area",
                "remarks": "APP-06 uses 'MW'"
            },
            {
                "value": "155",
                "label": "Surface Warfare",
                "subtext": "Mission area"
            },
            {
                "value": "102",
                "label": "Fixed Wing",
                "subtext": "Mobility",
                "remarks": "Not used by USAF"
            },
            {
                "value": "101",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tilt-Rotor",
                "subtext": "Mobility"
            },
            {
                "value": "100",
                "label": "Unmanned Aircraft (UA)/ Unmanned Aerial Vehicle (UAV)/ Unmanned Aircraft System (UAS)/ Remote Piloted Vehicle (RPV)",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "VSTOL/VTOL or Helicopter Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "143",
                "label": "Civilian",
                "subtext": "Organization"
            },
            {
                "value": "144",
                "label": "Government Organization / Government Organization Member",
                "subtext": "Organization"
            },
            {
                "value": "163",
                "label": "Battalion",
                "subtext": "Support Level"
            },
            {
                "value": "119",
                "label": "Brigade",
                "subtext": "Support Level"
            },
            {
                "value": "156",
                "label": "Command",
                "subtext": "Support Level"
            },
            {
                "value": "157",
                "label": "Company",
                "subtext": "Support Level"
            },
            {
                "value": "158",
                "label": "Platoon/Detachment",
                "subtext": "Support Level"
            },
            {
                "value": "159",
                "label": "Regiment Group",
                "subtext": "Support Level"
            },
            {
                "value": "160",
                "label": "Section",
                "subtext": "Support Level"
            },
            {
                "value": "161",
                "label": "Squad",
                "subtext": "Support Level"
            },
            {
                "value": "162",
                "label": "Team/Crew",
                "subtext": "Support Level"
            }
        ],
        "modifier2": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "110",
                "label": "Autonomous Control",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Close Range",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Expendable",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "121",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Light and Medium",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Long Range",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Medical Bed",
                "subtext": "Capability"
            },
            {
                "value": "119",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Medium Range",
                "subtext": "Capability"
            },
            {
                "value": "113",
                "label": "Mountain",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Multifunctional",
                "subtext": "Capability"
            },
            {
                "value": "102",
                "label": "Railroad/Railway",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Remotely Piloted",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Security Force Assistance",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Short Range",
                "subtext": "Capability"
            },
            {
                "value": "100",
                "label": "Airborne",
                "subtext": "Mobility"
            },
            {
                "value": "101",
                "label": "Bicycle Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "107",
                "label": "Fixed Wing",
                "subtext": "Mobility"
            },
            {
                "value": "109",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "108",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Ski",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tracked",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "Wheeled (Limited Cross Country)",
                "subtext": "Mobility"
            },
            {
                "value": "106",
                "label": "Wheeled X (Cross Country)",
                "subtext": "Mobility"
            }
        ]
    },
    {
        "value": "60",
        "label": "Cyberspace",
        "mainIcons": [
            {
                "value": "000000",
                "label": "Unspecified"
            },
            {
                "value": "110000",
                "label": "Cyberspace Unit/Cyberspace Unit (non specified)",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "110100",
                "label": "Combat Mission Team"
            },
            {
                "value": "110200",
                "label": "National Mission Team"
            },
            {
                "value": "110300",
                "label": "Cyber Protection Team"
            },
            {
                "value": "110600",
                "label": "Defensive Cyberspace"
            },
            {
                "value": "110700",
                "label": "Offensive Cyberspace"
            },
            {
                "value": "110800",
                "label": "Internet Service Provider"
            },
            {
                "value": "110900",
                "label": "Security/Security Operations"
            },
            {
                "value": "111000",
                "label": "Operations/Active Cyber Operations"
            },
            {
                "value": "120000",
                "label": "Threat Actors"
            },
            {
                "value": "120200",
                "label": "Insider"
            },
            {
                "value": "130000",
                "label": "Agent",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "130100",
                "label": "Firewall"
            },
            {
                "value": "130200",
                "label": "Firmware"
            },
            {
                "value": "140000",
                "label": "Application"
            },
            {
                "value": "140300",
                "label": "Search Engine"
            },
            {
                "value": "140400",
                "label": "Social Media"
            },
            {
                "value": "150000",
                "label": "Threat",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "150100",
                "label": "Malware"
            },
            {
                "value": "150200",
                "label": "Phishing"
            },
            {
                "value": "150300",
                "label": "Spear Phishing"
            },
            {
                "value": "150400",
                "label": "Whale Phishing"
            },
            {
                "value": "160000",
                "label": "Data"
            },
            {
                "value": "160100",
                "label": "Digital Currency"
            },
            {
                "value": "160200",
                "label": "Persona"
            },
            {
                "value": "170000",
                "label": "Endpoint",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "170100",
                "label": "Server"
            },
            {
                "value": "170200",
                "label": "Workstation"
            },
            {
                "value": "170300",
                "label": "Portable Electronic Device (PED)",
                "remarks": "Reserved for hierarchical purposes."
            },
            {
                "value": "170301",
                "label": "Smartphone/Mobile"
            },
            {
                "value": "170302",
                "label": "Tablet/Mobile Personal Device"
            },
            {
                "value": "170303",
                "label": "Laptop"
            },
            {
                "value": "170304",
                "label": "Health Monitor"
            },
            {
                "value": "170305",
                "label": "Smartvest"
            },
            {
                "value": "170306",
                "label": "Smartwatch"
            },
            {
                "value": "170307",
                "label": "Wearable"
            },
            {
                "value": "170400",
                "label": "Internet of Things Device"
            },
            {
                "value": "170500",
                "label": "Printer"
            },
            {
                "value": "170600",
                "label": "Router"
            },
            {
                "value": "170700",
                "label": "Switch"
            },
            {
                "value": "180000",
                "label": "Network"
            }
        ],
        "modifier1": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "12",
                "label": "Cloud"
            },
            {
                "value": "13",
                "label": "Data"
            },
            {
                "value": "107",
                "label": "Armored",
                "subtext": "Capability"
            },
            {
                "value": "106",
                "label": "Attack or Attack/Strike",
                "subtext": "Capability"
            },
            {
                "value": "108",
                "label": "Ballistic Missile/Ballistic Missile Defense Shooter",
                "subtext": "Capability"
            },
            {
                "value": "109",
                "label": "Bridge/Bridging",
                "subtext": "Capability"
            },
            {
                "value": "110",
                "label": "Cargo",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Close Protection",
                "subtext": "Capability"
            },
            {
                "value": "121",
                "label": "Combat",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Command and Control",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Command Post Node",
                "subtext": "Capability"
            },
            {
                "value": "08",
                "label": "Continuity of Operations",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Crowd and Riot Control",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "01",
                "label": "Defensive Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "164",
                "label": "Directed Energy",
                "subtext": "Capability"
            },
            {
                "value": "166",
                "label": "Electromagnetic",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Explosive Ordnance Disposal",
                "subtext": "Capability"
            },
            {
                "value": "10",
                "label": "Finance",
                "subtext": "Capability"
            },
            {
                "value": "133",
                "label": "Guided Missile",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Intelligence Surveillance Reconnaissance",
                "subtext": "Capability"
            },
            {
                "value": "09",
                "label": "Internet Service Provider (ISP)",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Joint Network Node",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "126",
                "label": "Maintenance",
                "subtext": "Capability"
            },
            {
                "value": "127",
                "label": "Medevac/Medic/Medical",
                "subtext": "Capability"
            },
            {
                "value": "113",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "02",
                "label": "Offensive Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "07",
                "label": "Operating System",
                "subtext": "Capability"
            },
            {
                "value": "134",
                "label": "Other Guided Missile",
                "subtext": "Capability"
            },
            {
                "value": "11",
                "label": "Out of Band",
                "subtext": "Capability"
            },
            {
                "value": "135",
                "label": "Petroleum/Petroleum Oil and Lubricants",
                "subtext": "Capability"
            },
            {
                "value": "06",
                "label": "Radio Frequency",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Retransmission Site",
                "subtext": "Capability"
            },
            {
                "value": "128",
                "label": "Search and Rescue",
                "subtext": "Capability"
            },
            {
                "value": "129",
                "label": "Security",
                "subtext": "Capability"
            },
            {
                "value": "130",
                "label": "Sniper",
                "subtext": "Capability"
            },
            {
                "value": "03",
                "label": "Social",
                "subtext": "Capability"
            },
            {
                "value": "131",
                "label": "Special Operations Forces",
                "subtext": "Capability"
            },
            {
                "value": "132",
                "label": "Special Weapons and Tactics (SWAT)",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Utility",
                "subtext": "Capability"
            },
            {
                "value": "136",
                "label": "Water",
                "subtext": "Capability"
            },
            {
                "value": "137",
                "label": "Weapon or Weapons",
                "subtext": "Capability"
            },
            {
                "value": "04",
                "label": "Wired",
                "subtext": "Capability"
            },
            {
                "value": "05",
                "label": "Wireless",
                "subtext": "Capability"
            },
            {
                "value": "139",
                "label": "Biological",
                "subtext": "CBRN"
            },
            {
                "value": "138",
                "label": "Chemical",
                "subtext": "CBRN"
            },
            {
                "value": "142",
                "label": "Decontamination",
                "subtext": "CBRN"
            },
            {
                "value": "141",
                "label": "Nuclear",
                "subtext": "CBRN"
            },
            {
                "value": "140",
                "label": "Radiological",
                "subtext": "CBRN"
            },
            {
                "value": "145",
                "label": "Accident",
                "subtext": "Composite Loss or Incident Qualifier"
            },
            {
                "value": "146",
                "label": "Assassination",
                "subtext": "Crime"
            },
            {
                "value": "147",
                "label": "Execution",
                "subtext": "Crime"
            },
            {
                "value": "165",
                "label": "Hijacker",
                "subtext": "Crime"
            },
            {
                "value": "148",
                "label": "Kidnapping",
                "subtext": "Crime"
            },
            {
                "value": "149",
                "label": "Piracy",
                "subtext": "Crime"
            },
            {
                "value": "150",
                "label": "Rape",
                "subtext": "Crime"
            },
            {
                "value": "151",
                "label": "Antisubmarine Warfare",
                "subtext": "Mission Area"
            },
            {
                "value": "152",
                "label": "Escort",
                "subtext": "Mission Area"
            },
            {
                "value": "153",
                "label": "Mine Countermeasures",
                "subtext": "Mission Area"
            },
            {
                "value": "154",
                "label": "Mine Warfare",
                "subtext": "Mission Area",
                "remarks": "APP-06 uses 'MW'"
            },
            {
                "value": "155",
                "label": "Surface Warfare",
                "subtext": "Mission area"
            },
            {
                "value": "102",
                "label": "Fixed Wing",
                "subtext": "Mobility",
                "remarks": "Not used by USAF"
            },
            {
                "value": "101",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tilt-Rotor",
                "subtext": "Mobility"
            },
            {
                "value": "100",
                "label": "Unmanned Aircraft (UA)/ Unmanned Aerial Vehicle (UAV)/ Unmanned Aircraft System (UAS)/ Remote Piloted Vehicle (RPV)",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "VSTOL/VTOL or Helicopter Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "143",
                "label": "Civilian",
                "subtext": "Organization"
            },
            {
                "value": "144",
                "label": "Government Organization / Government Organization Member",
                "subtext": "Organization"
            },
            {
                "value": "163",
                "label": "Battalion",
                "subtext": "Support Level"
            },
            {
                "value": "119",
                "label": "Brigade",
                "subtext": "Support Level"
            },
            {
                "value": "156",
                "label": "Command",
                "subtext": "Support Level"
            },
            {
                "value": "157",
                "label": "Company",
                "subtext": "Support Level"
            },
            {
                "value": "158",
                "label": "Platoon/Detachment",
                "subtext": "Support Level"
            },
            {
                "value": "159",
                "label": "Regiment Group",
                "subtext": "Support Level"
            },
            {
                "value": "160",
                "label": "Section",
                "subtext": "Support Level"
            },
            {
                "value": "161",
                "label": "Squad",
                "subtext": "Support Level"
            },
            {
                "value": "162",
                "label": "Team/Crew",
                "subtext": "Support Level"
            }
        ],
        "modifier2": [
            {
                "value": "00",
                "label": "Unspecified"
            },
            {
                "value": "07",
                "label": "Nation State"
            },
            {
                "value": "08",
                "label": "Nation State Sponsored"
            },
            {
                "value": "06",
                "label": "Advanced Persistent Threat",
                "subtext": "Capability"
            },
            {
                "value": "110",
                "label": "Autonomous Control",
                "subtext": "Capability"
            },
            {
                "value": "117",
                "label": "Close Range",
                "subtext": "Capability"
            },
            {
                "value": "122",
                "label": "Cyberspace",
                "subtext": "Capability"
            },
            {
                "value": "112",
                "label": "Expendable",
                "subtext": "Capability"
            },
            {
                "value": "118",
                "label": "Heavy",
                "subtext": "Capability"
            },
            {
                "value": "05",
                "label": "Internal Defense Measures",
                "subtext": "Capability"
            },
            {
                "value": "121",
                "label": "Light",
                "subtext": "Capability"
            },
            {
                "value": "120",
                "label": "Light and Medium",
                "subtext": "Capability"
            },
            {
                "value": "114",
                "label": "Long Range",
                "subtext": "Capability"
            },
            {
                "value": "124",
                "label": "Medical Bed",
                "subtext": "Capability"
            },
            {
                "value": "119",
                "label": "Medium",
                "subtext": "Capability"
            },
            {
                "value": "115",
                "label": "Medium Range",
                "subtext": "Capability"
            },
            {
                "value": "113",
                "label": "Mountain",
                "subtext": "Capability"
            },
            {
                "value": "125",
                "label": "Multifunctional",
                "subtext": "Capability"
            },
            {
                "value": "02",
                "label": "Open",
                "subtext": "Capability"
            },
            {
                "value": "102",
                "label": "Railroad/Railway",
                "subtext": "Capability"
            },
            {
                "value": "111",
                "label": "Remotely Piloted",
                "subtext": "Capability"
            },
            {
                "value": "03",
                "label": "Response Actions",
                "subtext": "Capability"
            },
            {
                "value": "01",
                "label": "Secured",
                "subtext": "Capability"
            },
            {
                "value": "123",
                "label": "Security Force Assistance",
                "subtext": "Capability"
            },
            {
                "value": "116",
                "label": "Short Range",
                "subtext": "Capability"
            },
            {
                "value": "100",
                "label": "Airborne",
                "subtext": "Mobility"
            },
            {
                "value": "101",
                "label": "Bicycle Equipped",
                "subtext": "Mobility"
            },
            {
                "value": "107",
                "label": "Fixed Wing",
                "subtext": "Mobility"
            },
            {
                "value": "109",
                "label": "Robotic",
                "subtext": "Mobility"
            },
            {
                "value": "108",
                "label": "Rotary Wing",
                "subtext": "Mobility"
            },
            {
                "value": "103",
                "label": "Ski",
                "subtext": "Mobility"
            },
            {
                "value": "104",
                "label": "Tracked",
                "subtext": "Mobility"
            },
            {
                "value": "105",
                "label": "Wheeled (Limited Cross Country)",
                "subtext": "Mobility"
            },
            {
                "value": "106",
                "label": "Wheeled X (Cross Country)",
                "subtext": "Mobility"
            }
        ]
    }
];

export const GUIDED_COUNTRY_OPTIONS: GuidedSymbolOption[] = [
    {
        "value": "00",
        "label": "Not Applicable"
    },
    {
        "value": "NATO",
        "label": "NATO"
    },
    {
        "value": "UN",
        "label": "United Nations"
    },
    {
        "value": "AFG",
        "label": "Afghanistan"
    },
    {
        "value": "ALB",
        "label": "Albania"
    },
    {
        "value": "DZA",
        "label": "Algeria"
    },
    {
        "value": "AGO",
        "label": "Angola"
    },
    {
        "value": "ATG",
        "label": "Antigua and Barbuda"
    },
    {
        "value": "ARG",
        "label": "Argentina"
    },
    {
        "value": "ARM",
        "label": "Armenia"
    },
    {
        "value": "AUS",
        "label": "Australia"
    },
    {
        "value": "AUT",
        "label": "Austria"
    },
    {
        "value": "AZE",
        "label": "Azerbaijan"
    },
    {
        "value": "BHS",
        "label": "Bahamas"
    },
    {
        "value": "BHR",
        "label": "Bahrain"
    },
    {
        "value": "BGD",
        "label": "Bangladesh"
    },
    {
        "value": "BRB",
        "label": "Barbados"
    },
    {
        "value": "BLR",
        "label": "Belarus"
    },
    {
        "value": "BEL",
        "label": "Belgium"
    },
    {
        "value": "BLZ",
        "label": "Belize"
    },
    {
        "value": "BEN",
        "label": "Benin"
    },
    {
        "value": "BTN",
        "label": "Bhutan"
    },
    {
        "value": "BOL",
        "label": "Bolivia"
    },
    {
        "value": "BIH",
        "label": "Bosnia and Herzegovina"
    },
    {
        "value": "BWA",
        "label": "Botswana"
    },
    {
        "value": "BRA",
        "label": "Brazil"
    },
    {
        "value": "BRN",
        "label": "Brunei Darussalam"
    },
    {
        "value": "BGR",
        "label": "Bulgaria"
    },
    {
        "value": "BFA",
        "label": "Burkina Faso"
    },
    {
        "value": "BDI",
        "label": "Burundi"
    },
    {
        "value": "KHM",
        "label": "Cambodia"
    },
    {
        "value": "CMR",
        "label": "Cameroon"
    },
    {
        "value": "CAN",
        "label": "Canada"
    },
    {
        "value": "CPV",
        "label": "Cape Verde"
    },
    {
        "value": "CAF",
        "label": "Central African Republic"
    },
    {
        "value": "TCD",
        "label": "Chad"
    },
    {
        "value": "CHL",
        "label": "Chile"
    },
    {
        "value": "CHN",
        "label": "China"
    },
    {
        "value": "COL",
        "label": "Colombia"
    },
    {
        "value": "COM",
        "label": "Comoros"
    },
    {
        "value": "COG",
        "label": "Congo"
    },
    {
        "value": "COD",
        "label": "Congo, Democratic Republic of the Congo"
    },
    {
        "value": "CRI",
        "label": "Costa Rica"
    },
    {
        "value": "CIV",
        "label": "Cote D'Ivoire"
    },
    {
        "value": "HRV",
        "label": "Croatia"
    },
    {
        "value": "CUB",
        "label": "Cuba"
    },
    {
        "value": "CUW",
        "label": "Curacao"
    },
    {
        "value": "CYP",
        "label": "Cyprus"
    },
    {
        "value": "CZE",
        "label": "Czech Republic"
    },
    {
        "value": "DNK",
        "label": "Denmark"
    },
    {
        "value": "DJI",
        "label": "Djibouti"
    },
    {
        "value": "DOM",
        "label": "Dominican Republic"
    },
    {
        "value": "ECU",
        "label": "Ecuador"
    },
    {
        "value": "EGY",
        "label": "Egypt"
    },
    {
        "value": "SLV",
        "label": "El Salvador"
    },
    {
        "value": "GNQ",
        "label": "Equatorial Guinea"
    },
    {
        "value": "ERI",
        "label": "Eritrea"
    },
    {
        "value": "EST",
        "label": "Estonia"
    },
    {
        "value": "SWZ",
        "label": "Eswatini (fmr. \"Swaziland\")"
    },
    {
        "value": "ETH",
        "label": "Ethiopia"
    },
    {
        "value": "FJI",
        "label": "Fiji"
    },
    {
        "value": "FIN",
        "label": "Finland"
    },
    {
        "value": "FRA",
        "label": "France"
    },
    {
        "value": "GAB",
        "label": "Gabon"
    },
    {
        "value": "GMB",
        "label": "Gambia"
    },
    {
        "value": "GEO",
        "label": "Georgia"
    },
    {
        "value": "DEU",
        "label": "Germany"
    },
    {
        "value": "GHA",
        "label": "Ghana"
    },
    {
        "value": "GRC",
        "label": "Greece"
    },
    {
        "value": "GTM",
        "label": "Guatemala"
    },
    {
        "value": "GIN",
        "label": "Guinea"
    },
    {
        "value": "GNB",
        "label": "Guinea-Bissau"
    },
    {
        "value": "GUY",
        "label": "Guyana"
    },
    {
        "value": "HTI",
        "label": "Haiti"
    },
    {
        "value": "HND",
        "label": "Honduras"
    },
    {
        "value": "HUN",
        "label": "Hungary"
    },
    {
        "value": "ISL",
        "label": "Iceland"
    },
    {
        "value": "IND",
        "label": "India"
    },
    {
        "value": "IDN",
        "label": "Indonesia"
    },
    {
        "value": "IRN",
        "label": "Iran, Islamic Republic of"
    },
    {
        "value": "IRQ",
        "label": "Iraq"
    },
    {
        "value": "IRL",
        "label": "Ireland"
    },
    {
        "value": "ISR",
        "label": "Israel"
    },
    {
        "value": "ITA",
        "label": "Italy"
    },
    {
        "value": "JAM",
        "label": "Jamaica"
    },
    {
        "value": "JPN",
        "label": "Japan"
    },
    {
        "value": "JOR",
        "label": "Jordan"
    },
    {
        "value": "KAZ",
        "label": "Kazakhstan"
    },
    {
        "value": "KEN",
        "label": "Kenya"
    },
    {
        "value": "PRK",
        "label": "Korea, Democratic People's Republic of"
    },
    {
        "value": "KOR",
        "label": "Korea, Republic of"
    },
    {
        "value": "XKX",
        "label": "Kosovo"
    },
    {
        "value": "KWT",
        "label": "Kuwait"
    },
    {
        "value": "KGZ",
        "label": "Kyrgyzstan"
    },
    {
        "value": "LAO",
        "label": "Laos People's Democratic Republic"
    },
    {
        "value": "LVA",
        "label": "Latvia"
    },
    {
        "value": "LBN",
        "label": "Lebanon"
    },
    {
        "value": "LSO",
        "label": "Lesotho"
    },
    {
        "value": "LBR",
        "label": "Liberia"
    },
    {
        "value": "LBY",
        "label": "Libyan Arab Jamahiriya"
    },
    {
        "value": "LTU",
        "label": "Lithuania"
    },
    {
        "value": "LUX",
        "label": "Luxembourg"
    },
    {
        "value": "MAC",
        "label": "Macao"
    },
    {
        "value": "MKD",
        "label": "Macedonia, the Former Yugoslav Republic of"
    },
    {
        "value": "MDG",
        "label": "Madagascar"
    },
    {
        "value": "MWI",
        "label": "Malawi"
    },
    {
        "value": "MYS",
        "label": "Malaysia"
    },
    {
        "value": "MDV",
        "label": "Maldives"
    },
    {
        "value": "MLI",
        "label": "Mali"
    },
    {
        "value": "MLT",
        "label": "Malta"
    },
    {
        "value": "MRT",
        "label": "Mauritania"
    },
    {
        "value": "MUS",
        "label": "Mauritius"
    },
    {
        "value": "MEX",
        "label": "Mexico"
    },
    {
        "value": "MDA",
        "label": "Moldova, Republic of"
    },
    {
        "value": "MCO",
        "label": "Monaco"
    },
    {
        "value": "MNG",
        "label": "Mongolia"
    },
    {
        "value": "MNE",
        "label": "Montenegro"
    },
    {
        "value": "MAR",
        "label": "Morocco"
    },
    {
        "value": "MOZ",
        "label": "Mozambique"
    },
    {
        "value": "MMR",
        "label": "Myanmar"
    },
    {
        "value": "NAM",
        "label": "Namibia"
    },
    {
        "value": "NPL",
        "label": "Nepal"
    },
    {
        "value": "NLD",
        "label": "Netherlands"
    },
    {
        "value": "NZL",
        "label": "New Zealand"
    },
    {
        "value": "NIC",
        "label": "Nicaragua"
    },
    {
        "value": "NER",
        "label": "Niger"
    },
    {
        "value": "NGA",
        "label": "Nigeria"
    },
    {
        "value": "NOR",
        "label": "Norway"
    },
    {
        "value": "OMN",
        "label": "Oman"
    },
    {
        "value": "PAK",
        "label": "Pakistan"
    },
    {
        "value": "PSE",
        "label": "Palestine State"
    },
    {
        "value": "PAN",
        "label": "Panama"
    },
    {
        "value": "PNG",
        "label": "Papua New Guinea"
    },
    {
        "value": "PRY",
        "label": "Paraguay"
    },
    {
        "value": "PER",
        "label": "Peru"
    },
    {
        "value": "PHL",
        "label": "Philippines"
    },
    {
        "value": "POL",
        "label": "Poland"
    },
    {
        "value": "PRT",
        "label": "Portugal"
    },
    {
        "value": "QAT",
        "label": "Qatar"
    },
    {
        "value": "ROU",
        "label": "Romania"
    },
    {
        "value": "RUS",
        "label": "Russian Federation"
    },
    {
        "value": "RWA",
        "label": "Rwanda"
    },
    {
        "value": "BLM",
        "label": "Saint Barthelemy"
    },
    {
        "value": "KNA",
        "label": "Saint Kitts and Nevis"
    },
    {
        "value": "SMR",
        "label": "San Marino"
    },
    {
        "value": "STP",
        "label": "Sao Tome and Principe"
    },
    {
        "value": "SAU",
        "label": "Saudi Arabia"
    },
    {
        "value": "SEN",
        "label": "Senegal"
    },
    {
        "value": "SRB",
        "label": "Serbia"
    },
    {
        "value": "SYC",
        "label": "Seychelles"
    },
    {
        "value": "SLE",
        "label": "Sierra Leone"
    },
    {
        "value": "SGP",
        "label": "Singapore"
    },
    {
        "value": "SVK",
        "label": "Slovakia"
    },
    {
        "value": "SVN",
        "label": "Slovenia"
    },
    {
        "value": "SOM",
        "label": "Somalia"
    },
    {
        "value": "ZAF",
        "label": "South Africa"
    },
    {
        "value": "SSD",
        "label": "South Sudan"
    },
    {
        "value": "ESP",
        "label": "Spain"
    },
    {
        "value": "LKA",
        "label": "Sri Lanka"
    },
    {
        "value": "SDN",
        "label": "Sudan"
    },
    {
        "value": "SUR",
        "label": "Suriname"
    },
    {
        "value": "SWE",
        "label": "Sweden"
    },
    {
        "value": "CHE",
        "label": "Switzerland"
    },
    {
        "value": "SYR",
        "label": "Syrian Arab Republic"
    },
    {
        "value": "TWN",
        "label": "Taiwan"
    },
    {
        "value": "TJK",
        "label": "Tajikistan"
    },
    {
        "value": "TZA",
        "label": "Tanzania, United Republic of"
    },
    {
        "value": "THA",
        "label": "Thailand"
    },
    {
        "value": "TLS",
        "label": "Timor-Leste"
    },
    {
        "value": "TGO",
        "label": "Togo"
    },
    {
        "value": "TON",
        "label": "Tonga"
    },
    {
        "value": "TTO",
        "label": "Trinidad and Tobago"
    },
    {
        "value": "TUN",
        "label": "Tunisia"
    },
    {
        "value": "TUR",
        "label": "Turkey"
    },
    {
        "value": "TKM",
        "label": "Turkmenistan"
    },
    {
        "value": "UGA",
        "label": "Uganda"
    },
    {
        "value": "UKR",
        "label": "Ukraine"
    },
    {
        "value": "ARE",
        "label": "United Arab Emirates"
    },
    {
        "value": "GBR",
        "label": "United Kingdom"
    },
    {
        "value": "USA",
        "label": "United States"
    },
    {
        "value": "URY",
        "label": "Uruguay"
    },
    {
        "value": "UZB",
        "label": "Uzbekistan"
    },
    {
        "value": "VUT",
        "label": "Vanuatu"
    },
    {
        "value": "VEN",
        "label": "Venezuela"
    },
    {
        "value": "VNM",
        "label": "Viet Nam"
    },
    {
        "value": "YEM",
        "label": "Yemen"
    },
    {
        "value": "ZMB",
        "label": "Zambia"
    },
    {
        "value": "ZWE",
        "label": "Zimbabwe"
    }
];

export const findGuidedSymbolSet = (value: string | undefined): GuidedSymbolSet => (
    GUIDED_SYMBOL_SETS.find((entry) => entry.value === value)
    || GUIDED_SYMBOL_SETS.find((entry) => entry.value === '10')
    || GUIDED_SYMBOL_SETS[0]
);
