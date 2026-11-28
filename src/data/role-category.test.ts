import assert from "node:assert/strict";
import { test } from "node:test";
import { roleCategory, roleLocations, type RoleCategory } from "./role-category";

// Real titles and ATS teams, copied from data/roles/ on 2026-11-18.
const CASES: [string, string, RoleCategory][] = [
  ["Sr. Sales Engineer - Cybersecurity", "Sales", "Sales"],
  ["Licensed Electrician Vendors", "Operations", "Hardware"],
  ["Licensed General Contractor Vendors", "Operations", "Operations"],
  ["TEST – Careers site (do not apply)", "", "Other"],
  ["Remote Licensed Clinical Social Worker", "", "Clinical"],
  ["Enterprise Account Executive - Philadelphia", "Sales", "Sales"],
  ["Founding Deployment Strategist", "GTM", "Sales"],
  ["Solutions Engineer", "GTM", "Sales"],
  ["Sales Development Representative, German Speaking", "Sales Development", "Sales"],
  ["Business Development Manager - U.S. Department of Defense", "Business Development", "Sales"],
  ["Director of Technology Partnerships", "Partnerships", "Sales"],
  ["Senior GTM Strategy & Operations Manager, Mid-Late Sales Funnel", "Revenue", "Sales"],
  ["Account Director, Enterprise (East)", "Sales", "Sales"],
  ["Software Engineer, C++", "Mission Systems : Battlespace Awareness Engineering", "Engineering"],
  ["Staff Software Engineer, Infrastructure (Distributed Systems)", "Software Engineering - Infrastructure", "Engineering"],
  ["Senior / Staff Full-Stack Engineer, AI Visuals", "Engineering", "Engineering"],
  ["Member of Technical Staff, LLM Infrastructure", "Engineering", "Engineering"],
  ["Staff Mechanical Engineer - Solar Mechanisms & Deployables", "Engineering - Hardware", "Hardware"],
  ["Analog IC Layout Engineer", "Brain Interfaces Hardware", "Hardware"],
  ["Welder", "Tech Hardware Eng Platform Div Manufacturing : Rocket Motor Systems Production : Fabrication", "Hardware"],
  ["Physical Design Engineer - Block Level, Subsystem Implementation", "ASIC", "Hardware"],
  ["Senior Supplier Quality Engineer", "Quality - Devens", "Hardware"],
  ["Machine Learning Engineer - Foundational", "R&D", "Data & AI"],
  ["Data Engineer, Product", "Data Science & Analytics", "Data & AI"],
  ["Computer Vision Engineer, Space", "AFS : Space Engineering : GNC & Simulation Engineering", "Data & AI"],
  ["Researcher, Models (UK)", "Research", "Research"],
  ["Quantum Scientist - Applied QEC", "Research", "Research"],
  ["Scientist - Viral Gene Delivery", "Bioengineering", "Research"],
  ["Research Engineer, World Models", "Autonomy & Algorithms", "Research"],
  ["Recruiter, Engineering", "People : Talent Acquisition", "People"],
  ["Product Designer", "Design", "Design"],
  ["Senior Product Marketing Manager", "Marketing", "Marketing"],
  ["Product Manager, Payments", "Product", "Product"],
  ["Customer Success Manager", "Customer Success", "Customer Success"],
  ["Senior Revenue Accountant", "Finance", "Finance"],
  ["Senior Counsel, Commercial", "Legal", "Legal"],
  ["Nurse Practitioner", "Clinical", "Clinical"],
  ["Supply Planner", "Operations", "Operations"],
  ["Box Truck Driver (Dallas-Fort Worth)", "Warehouse Operations", "Operations"],
  ["Shipping and Receiving Clerk", "Persona AI", "Operations"],
  ["Export Logistics Manager", "Manufacturing : Undersea Reconnaissance & Strike - Production : Production Operations", "Operations"],
  ["Senior Manager, Corporate Health", "Data Center Operations", "Operations"],
  ["General Application", "General", "Other"],
];

test("roleCategory: real titles land in their function", () => {
  const wrong = CASES.filter(([t, team, want]) => roleCategory(t, team) !== want).map(([t, team, want]) => `${t} [${team}] → ${roleCategory(t, team)}, want ${want}`);
  assert.deepEqual(wrong, []);
});

test("roleLocations: normalizes and splits multi-location strings", () => {
  assert.deepEqual(roleLocations("San Francisco, CA | New York City, NY | Seattle, WA"), ["San Francisco", "New York", "Seattle"]);
  assert.deepEqual(roleLocations("Washington, District of Columbia, United States"), ["Washington, DC"]);
  assert.deepEqual(roleLocations("Cambridge, MA USA; San Francisco, CA USA"), ["Cambridge", "San Francisco"]);
  assert.deepEqual(roleLocations("San Francisco, CA, New York, NY, Portland, OR, or Remote within Canada or United States"), ["San Francisco", "New York", "Portland", "Remote", "United States"]);
  assert.deepEqual(roleLocations("New York, NY (HQ)"), ["New York"]);
  assert.deepEqual(roleLocations("United States (Remote)"), ["Remote"]);
  assert.deepEqual(roleLocations("Austin, TX", true), ["Austin", "Remote"]);
  assert.deepEqual(roleLocations(""), []);
});
