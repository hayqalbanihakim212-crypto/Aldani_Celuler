// Jalankan: node scripts/test-query-parser.js   (dari folder backend)
const assert = require("node:assert/strict");
const { parseSearchQuery: p } = require("../src/utils/queryParser");

const cases = [
  ["realme", { terms: ["realme"], minPrice: null, maxPrice: null }],
  ["hp di bawah 3 jt", { terms: [], maxPrice: 3000000, minPrice: null }],
  ["hp dibawah 2 jt an", { terms: [], maxPrice: 2000000, minPrice: null }],
  ["hp 2 jt an", { terms: [], minPrice: 1600000, maxPrice: 2400000, approximate: true }],
  ["samsung 2-3 jt", { terms: ["samsung"], minPrice: 2000000, maxPrice: 3000000 }],
  ["antara 2 jt dan 3 jt", { terms: [], minPrice: 2000000, maxPrice: 3000000 }],
  ["iphone diatas 5 juta", { category: "iPhone", minPrice: 5000000, maxPrice: null }],
  ["oppo 500rb ke bawah", { terms: ["oppo"], maxPrice: 500000 }],
  ["hp <3jt", { maxPrice: 3000000 }],
  ["hp 3,5 jt", { minPrice: 2800000, maxPrice: 4200000 }],
  ["hp 3.000.000", { minPrice: 2400000, maxPrice: 3600000 }],
  ["rp 1.500.000 kebawah", { maxPrice: 1500000 }],
  ["realme c55 128gb", { terms: ["realme", "c55", "128gb"], minPrice: null }],
  ["redmi 12 dibawah 2 juta", { terms: ["redmi", "12"], maxPrice: 2000000 }],
  ["redmi termurah", { terms: ["redmi"], sort: "price", order: "ASC" }],
  ["<script>alert(1)</script> 3jt", { terms: ["alert", "1"] }],
];

let failed = 0;
for (const [query, expected] of cases) {
  const got = p(query);
  try {
    for (const [key, value] of Object.entries(expected)) assert.deepEqual(got[key], value, `${key}`);
    console.log("ok  ", query);
  } catch (error) {
    failed++;
    console.log("FAIL", query, "->", error.message, JSON.stringify(got));
  }
}
if (failed) { console.log(`\n${failed} gagal`); process.exit(1); }
console.log(`\nSemua ${cases.length} kasus lulus`);
