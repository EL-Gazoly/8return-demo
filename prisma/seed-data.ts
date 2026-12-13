/** Stable identities of the seeded orders (dates are generated relative to run time in seed.ts). */
export const SCENARIOS = {
  inside_recent: { orderNumber: "#1001", email: "anna.schmidt@example.com", name: "Anna Schmidt" },
  inside_one_item: { orderNumber: "#1002", email: "luca.rossi@example.com", name: "Luca Rossi" },
  inside_multi: { orderNumber: "#1003", email: "marie.dubois@example.com", name: "Marie Dubois" },
  boundary_last_day: { orderNumber: "#1004", email: "jan.devries@example.com", name: "Jan de Vries" },
  boundary_expired: { orderNumber: "#1005", email: "sofia.garcia@example.com", name: "Sofia Garcia" },
  weekend_extended: { orderNumber: "#1006", email: "pieter.jansen@example.com", name: "Pieter Jansen" },
  outside_20_days: { orderNumber: "#1007", email: "elena.nowak@example.com", name: "Elena Nowak" },
  outside_45_days: { orderNumber: "#1008", email: "oskar.lindqvist@example.com", name: "Oskar Lindqvist" },
  outside_90_days: { orderNumber: "#1009", email: "chloe.martin@example.com", name: "Chloe Martin" },
  undelivered: { orderNumber: "#1010", email: "tomas.novak@example.com", name: "Tomas Novak" },
  partial_delivery: { orderNumber: "#1011", email: "ines.costa@example.com", name: "Ines Costa" },
  personalised: { orderNumber: "#1012", email: "henrik.larsen@example.com", name: "Henrik Larsen" },
  digital_waived: { orderNumber: "#1013", email: "giulia.bianchi@example.com", name: "Giulia Bianchi" },
  digital_partial: { orderNumber: "#1014", email: "mateusz.kowalski@example.com", name: "Mateusz Kowalski" },
  final_sale: { orderNumber: "#1015", email: "laura.fischer@example.com", name: "Laura Fischer" },
  multi_quantity: { orderNumber: "#1016", email: "daniel.murphy@example.com", name: "Daniel Murphy" },
  withdrawn_email_failed: { orderNumber: "#1017", email: "emma.johansson@example.com", name: "Emma Johansson" },
  withdrawn_return_created: { orderNumber: "#1018", email: "karl.weber@example.com", name: "Karl Weber" },
  withdrawn_received: { orderNumber: "#1019", email: "nina.petrova@example.com", name: "Nina Petrova" },
  delivered_today: { orderNumber: "#1020", email: "victor.almeida@example.com", name: "Victor Almeida" },
} as const;

export type ScenarioKey = keyof typeof SCENARIOS;
