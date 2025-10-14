// import assert from 'node:assert';
// import { describe, it } from 'node:test';
// import { filterInventory } from '../packages/agents/tools/inventory-filter.js';

// describe('Inventory Filter Tool', () => {
//   const mockInventory = [
//     {
//       make: 'Toyota',
//       model: 'Camry',
//       color: 'red',
//       price: 25000,
//       specs: { engine: '2.5L', transmission: 'Auto' },
//       features: ['GPS', 'Bluetooth']
//     },
//     {
//       make: 'Honda',
//       model: 'Civic',
//       color: 'blue',
//       price: 22000,
//       specs: { engine: '1.8L', transmission: 'Manual' },
//       features: ['Bluetooth', 'Backup Camera']
//     },
//     {
//       make: 'Toyota',
//       model: 'Prius',
//       color: 'white',
//       price: 28000,
//       specs: { engine: 'Hybrid', transmission: 'CVT' },
//       features: ['GPS', 'Lane Assist']
//     },
//     {
//       make: 'BMW',
//       model: 'X3',
//       color: 'black',
//       price: 45000,
//       specs: { engine: '3.0L', transmission: 'Auto' },
//       features: ['GPS', 'Premium Audio', 'Sunroof']
//     }
//   ];

//   const mockInventoryMeta = {
//     totalVehicles: 4,
//     make: ['Toyota', 'Honda', 'BMW'],
//     model: ['Camry', 'Civic', 'Prius', 'X3'],
//     color: ['red', 'blue', 'white', 'black'],
//     price: ['25000', '22000', '28000', '45000'],
//     'specs.engine': ['2.5L', '1.8L', 'Hybrid', '3.0L'],
//     'specs.transmission': ['Auto', 'Manual', 'CVT'],
//     features: ['GPS', 'Bluetooth', 'Backup Camera', 'Lane Assist', 'Premium Audio', 'Sunroof']
//   };

//   describe('perfect matches', () => {
//     it('should return perfect matches for single filter', () => {
//       const result = filterInventory(
//         { filters: [{ field: 'make', values: ['Toyota'] }] },
//         mockInventory,
//         mockInventoryMeta
//       );

//       assert.strictEqual(result.perfect_match.length, 2);
//       assert.ok(result.perfect_match.every(item => item.make === 'Toyota'));
//       assert.strictEqual(result.close_match.length, 0);
//     });

//     it('should return perfect matches for multiple filters', () => {
//       const result = filterInventory(
//         {
//           filters: [
//             { field: 'make', values: ['Toyota'] },
//             { field: 'color', values: ['red'] }
//           ]
//         },
//         mockInventory,
//         mockInventoryMeta
//       );

//       assert.strictEqual(result.perfect_match.length, 1);
//       assert.strictEqual(result.perfect_match[0].make, 'Toyota');
//       assert.strictEqual(result.perfect_match[0].color, 'red');
//       assert.strictEqual(result.close_match.length, 0);
//     });

//     it('should handle nested field filters', () => {
//       const result = filterInventory(
//         { filters: [{ field: 'specs.engine', values: ['2.5L'] }] },
//         mockInventory,
//         mockInventoryMeta
//       );

//       assert.strictEqual(result.perfect_match.length, 1);
//       assert.strictEqual(result.perfect_match[0].make, 'Toyota');
//       assert.strictEqual(result.perfect_match[0].model, 'Camry');
//       assert.strictEqual(result.close_match.length, 0);
//     });

//     it('should handle multiple values in single filter', () => {
//       const result = filterInventory(
//         { filters: [{ field: 'color', values: ['red', 'blue'] }] },
//         mockInventory,
//         mockInventoryMeta
//       );

//       assert.strictEqual(result.perfect_match.length, 2);
//       assert.ok(result.perfect_match.some(item => item.color === 'red'));
//       assert.ok(result.perfect_match.some(item => item.color === 'blue'));
//       assert.strictEqual(result.close_match.length, 0);
//     });

//     it('should be case insensitive', () => {
//       const result = filterInventory(
//         { filters: [{ field: 'make', values: ['TOYOTA'] }] },
//         mockInventory,
//         mockInventoryMeta
//       );

//       assert.strictEqual(result.perfect_match.length, 2);
//       assert.ok(result.perfect_match.every(item => item.make === 'Toyota'));
//       assert.strictEqual(result.close_match.length, 0);
//     });
//   });

//   describe('close matches', () => {
//     it('should return close matches when 60%+ criteria met', () => {
//       const result = filterInventory(
//         {
//           filters: [
//             { field: 'make', values: ['Toyota'] },
//             { field: 'color', values: ['red'] },
//             { field: 'price', values: ['99999'] } // This won't match
//           ]
//         },
//         mockInventory,
//         mockInventoryMeta
//       );

//       // Toyota Camry should be close match (2/3 filters = 66.7%, above 60% threshold)
//       assert.strictEqual(result.perfect_match.length, 0);
//       assert.strictEqual(result.close_match.length, 1);
//       assert.strictEqual(result.close_match[0].make, 'Toyota');
//       assert.strictEqual(result.close_match[0].color, 'red');
//     });

//     it('should distinguish between perfect and close matches', () => {
//       const result = filterInventory(
//         {
//           filters: [
//             { field: 'make', values: ['Toyota'] },
//             { field: 'specs.transmission', values: ['Auto'] }
//           ]
//         },
//         mockInventory,
//         mockInventoryMeta
//       );

//       // Toyota Camry should be perfect match (both filters match)
//       // Toyota Prius should be close match (only make matches, CVT != Auto)
//       assert.strictEqual(result.perfect_match.length, 1);
//       assert.strictEqual(result.perfect_match[0].model, 'Camry');

//       assert.strictEqual(result.close_match.length, 0); // Prius has 1/2 = 50%, below 60% threshold
//     });
//   });

//   describe('edge cases', () => {
//     it('should return error when no filters provided', () => {
//       const result = filterInventory(
//         { filters: [] },
//         mockInventory,
//         mockInventoryMeta
//       );

//       assert.strictEqual(result.perfect_match.length, 0);
//       assert.strictEqual(result.close_match.length, 0);
//       assert.ok(result.error);
//       assert.ok(result.error.includes('No filters provided'));
//     });

//     it('should return error when filters array is empty', () => {
//       const result = filterInventory(
//         { filters: [] },
//         mockInventory,
//         mockInventoryMeta
//       );

//       assert.strictEqual(result.perfect_match.length, 0);
//       assert.strictEqual(result.close_match.length, 0);
//       assert.ok(result.error);
//       assert.ok(result.error.includes('No filters provided'));
//     });

//     it('should handle invalid filter fields gracefully', () => {
//       const result = filterInventory(
//         { filters: [{ field: 'nonexistent_field', values: ['anything'] }] },
//         mockInventory,
//         mockInventoryMeta
//       );

//       // Should return error since no valid filters
//       assert.strictEqual(result.perfect_match.length, 0);
//       assert.strictEqual(result.close_match.length, 0);
//       assert.ok(result.error);
//       assert.ok(result.error.includes('No valid filters found'));
//     });

//     it('should handle filters with no matching values', () => {
//       const result = filterInventory(
//         { filters: [{ field: 'make', values: ['Ferrari'] }] },
//         mockInventory,
//         mockInventoryMeta
//       );

//       assert.strictEqual(result.perfect_match.length, 0);
//       assert.strictEqual(result.close_match.length, 0);
//     });

//     it('should handle empty inventory', () => {
//       const result = filterInventory(
//         { filters: [{ field: 'make', values: ['Toyota'] }] },
//         [],
//         { totalVehicles: 0 }
//       );

//       assert.strictEqual(result.perfect_match.length, 0);
//       assert.strictEqual(result.close_match.length, 0);
//     });

//     it('should handle missing nested fields', () => {
//       const inventoryWithMissing = [
//         { make: 'Toyota', model: 'Camry' }, // No specs field
//         { make: 'Honda', specs: { engine: '1.8L' } } // Has specs field
//       ];

//       const result = filterInventory(
//         { filters: [{ field: 'specs.engine', values: ['1.8L'] }] },
//         inventoryWithMissing,
//         { 'specs.engine': ['1.8L'] }
//       );

//       assert.strictEqual(result.perfect_match.length, 1);
//       assert.strictEqual(result.perfect_match[0].make, 'Honda');
//       assert.strictEqual(result.close_match.length, 0);
//     });
//   });

//   describe('complex filtering scenarios', () => {
//     it('should handle combination of flat and nested fields', () => {
//       const result = filterInventory(
//         {
//           filters: [
//             { field: 'make', values: ['Toyota'] },
//             { field: 'specs.transmission', values: ['Auto'] },
//             { field: 'color', values: ['red'] }
//           ]
//         },
//         mockInventory,
//         mockInventoryMeta
//       );

//       assert.strictEqual(result.perfect_match.length, 1);
//       assert.strictEqual(result.perfect_match[0].model, 'Camry');
//       assert.strictEqual(result.close_match.length, 0);
//     });

//     it('should handle price range-like filtering', () => {
//       const result = filterInventory(
//         { filters: [{ field: 'price', values: ['22000', '25000'] }] },
//         mockInventory,
//         mockInventoryMeta
//       );

//       assert.strictEqual(result.perfect_match.length, 2);
//       assert.ok(result.perfect_match.some(item => item.price === 22000));
//       assert.ok(result.perfect_match.some(item => item.price === 25000));
//       assert.strictEqual(result.close_match.length, 0);
//     });

//     it('should properly calculate close match percentage', () => {
//       // Test with 5 filters where item matches exactly 3 (60%) and 4 (80%)
//       const result = filterInventory(
//         {
//           filters: [
//             { field: 'make', values: ['Toyota'] },        // Camry matches
//             { field: 'color', values: ['red'] },          // Camry matches
//             { field: 'specs.engine', values: ['2.5L'] },  // Camry matches
//             { field: 'specs.transmission', values: ['Auto'] }, // Camry matches
//             { field: 'price', values: ['99999'] }         // Camry doesn't match
//           ]
//         },
//         mockInventory,
//         mockInventoryMeta
//       );

//       // Camry matches 4/5 = 80%, should be close match
//       assert.strictEqual(result.perfect_match.length, 0);
//       assert.strictEqual(result.close_match.length, 1);
//       assert.strictEqual(result.close_match[0].model, 'Camry');
//     });
//   });
// });
