// import assert from 'node:assert';
// import { afterEach, beforeEach, describe, it, mock } from 'node:test';
// import { StoreService } from '../plugins/store.js';

// describe('StoreService', () => {
//   let storeService: any;
//   let mockInventoryStorage: any;
//   let mockRedisCache: any;

//   beforeEach(() => {
//     // Create mocks
//     mockInventoryStorage = {
//       get: mock.fn(),
//       setex: mock.fn(),
//       quit: mock.fn()
//     };

//     mockRedisCache = {
//       get: mock.fn(),
//       setex: mock.fn(),
//       quit: mock.fn()
//     };

//     // Create service instance
//     storeService = new StoreService({
//       sharedRedisURI: 'redis://localhost:6379',
//       options: { lazyConnect: true },
//       redisCache: mockRedisCache
//     });

//     // Override private properties with mocks
//     (storeService as any).inventoryStorage = mockInventoryStorage;
//     (storeService as any).redisCache = mockRedisCache;
//   });

//   afterEach(() => {
//     mock.restoreAll();
//   });

//   describe('getInventory caching behavior', () => {
//     const storeId = 'teststore.com';
//     const cacheKey = `${storeId}:inventory`;

//     const mockInventoryData = [
//       { make: 'Toyota', model: 'Camry', price: 25000, colors: ['red', 'blue'] },
//       { make: 'Honda', model: 'Civic', price: 22000, colors: ['white', 'black'] }
//     ];

//     const expectedResult = {
//       inventory: mockInventoryData,
//       meta: {
//         totalVehicles: 2,
//         make: ['Toyota', 'Honda'],
//         model: ['Camry', 'Civic'],
//         price: ['25000', '22000'],
//         colors: ['red', 'blue', 'white', 'black']
//       }
//     };

//     it('should return from local cache first and not call Redis', async () => {
//       // Setup: Put data in local cache
//       (storeService as any).inventoryLocalCache.set(cacheKey, expectedResult);

//       const result = await storeService.getInventory(storeId);

//       assert.deepStrictEqual(result, expectedResult);
//       assert.strictEqual(mockRedisCache.get.mock.callCount(), 0);
//       assert.strictEqual(mockInventoryStorage.get.mock.callCount(), 0);
//     });

//     it('should fetch from Redis cache if not in local cache', async () => {
//       // Setup: Redis has cached data
//       mockRedisCache.get.mock.mockImplementationOnce(() =>
//         Promise.resolve(JSON.stringify(expectedResult))
//       );

//       const result = await storeService.getInventory(storeId);

//       assert.deepStrictEqual(result, expectedResult);
//       assert.strictEqual(mockRedisCache.get.mock.callCount(), 1);
//       assert.strictEqual(mockInventoryStorage.get.mock.callCount(), 0);

//       // Should update local cache
//       const localCached = (storeService as any).inventoryLocalCache.get(cacheKey);
//       assert.deepStrictEqual(localCached, expectedResult);
//     });

//     it('should fetch from shared storage if not in any cache', async () => {
//       // Setup: No cache, but shared storage has data
//       mockRedisCache.get.mock.mockImplementationOnce(() => Promise.resolve(null));
//       mockInventoryStorage.get.mock.mockImplementationOnce(() =>
//         Promise.resolve(JSON.stringify(mockInventoryData))
//       );

//       const result = await storeService.getInventory(storeId);

//       assert.deepStrictEqual(result, expectedResult);
//       assert.strictEqual(mockRedisCache.get.mock.callCount(), 1);
//       assert.strictEqual(mockInventoryStorage.get.mock.callCount(), 1);

//       // Should update both caches
//       assert.strictEqual(mockRedisCache.setex.mock.callCount(), 1);
//       const [key, ttl, data] = mockRedisCache.setex.mock.calls[0].arguments;
//       assert.strictEqual(key, cacheKey);
//       assert.strictEqual(ttl, 30 * 60); // 30 minutes
//       assert.deepStrictEqual(JSON.parse(data), expectedResult);

//       const localCached = (storeService as any).inventoryLocalCache.get(cacheKey);
//       assert.deepStrictEqual(localCached, expectedResult);
//     });

//     it('should return null if data not found anywhere', async () => {
//       mockRedisCache.get.mock.mockImplementationOnce(() => Promise.resolve(null));
//       mockInventoryStorage.get.mock.mockImplementationOnce(() => Promise.resolve(null));

//       const result = await storeService.getInventory(storeId);

//       assert.strictEqual(result, null);
//       assert.strictEqual(mockRedisCache.setex.mock.callCount(), 0);
//     });

//     it('should stop fetching once data is found', async () => {
//       // Put data in Redis cache
//       mockRedisCache.get.mock.mockImplementationOnce(() =>
//         Promise.resolve(JSON.stringify(expectedResult))
//       );

//       await storeService.getInventory(storeId);

//       // Should not call shared storage since Redis had data
//       assert.strictEqual(mockInventoryStorage.get.mock.callCount(), 0);
//     });
//   });

//   describe('metadata extraction', () => {
//     it('should handle flat object structures', async () => {
//       const flatInventory = [
//         { make: 'Toyota', price: 25000, available: true },
//         { make: 'Honda', price: 22000, available: false }
//       ];

//       mockRedisCache.get.mock.mockImplementationOnce(() => Promise.resolve(null));
//       mockInventoryStorage.get.mock.mockImplementationOnce(() =>
//         Promise.resolve(JSON.stringify(flatInventory))
//       );

//       const result = await storeService.getInventory('test.com');

//       assert.deepStrictEqual(result?.meta, {
//         totalVehicles: 2,
//         make: ['Toyota', 'Honda'],
//         price: ['25000', '22000'],
//         available: ['true', 'false']
//       });
//     });

//     it('should handle nested object structures', async () => {
//       const nestedInventory = [
//         {
//           make: 'Toyota',
//           specs: { engine: '2.5L', transmission: 'Auto' },
//           features: { safety: { airbags: 6, abs: true } }
//         }
//       ];

//       mockRedisCache.get.mock.mockImplementationOnce(() => Promise.resolve(null));
//       mockInventoryStorage.get.mock.mockImplementationOnce(() =>
//         Promise.resolve(JSON.stringify(nestedInventory))
//       );

//       const result = await storeService.getInventory('test.com');

//       assert.deepStrictEqual(result?.meta, {
//         totalVehicles: 1,
//         make: ['Toyota'],
//         'specs.engine': ['2.5L'],
//         'specs.transmission': ['Auto'],
//         'features.safety.airbags': ['6'],
//         'features.safety.abs': ['true']
//       });
//     });

//     it('should handle array values by spreading them', async () => {
//       const arrayInventory = [
//         { make: 'Toyota', colors: ['red', 'blue', 'white'] },
//         { make: 'Honda', colors: ['black', 'white'] }
//       ];

//       mockRedisCache.get.mock.mockImplementationOnce(() => Promise.resolve(null));
//       mockInventoryStorage.get.mock.mockImplementationOnce(() =>
//         Promise.resolve(JSON.stringify(arrayInventory))
//       );

//       const result = await storeService.getInventory('test.com');

//       // Arrays are processed in Set, so order may vary
//       assert.strictEqual(result?.meta.totalVehicles, 2);
//       assert.deepStrictEqual(result?.meta.make, ['Toyota', 'Honda']);
//       assert.ok(Array.isArray(result?.meta.colors));
//       assert.strictEqual(result?.meta.colors?.length, 4);
//       assert.ok(result?.meta.colors?.includes('red'));
//       assert.ok(result?.meta.colors?.includes('blue'));
//       assert.ok(result?.meta.colors?.includes('white'));
//       assert.ok(result?.meta.colors?.includes('black'));
//     });

//     it('should handle arrays of objects recursively', async () => {
//       const complexInventory = [
//         {
//           make: 'Toyota',
//           options: [
//             { name: 'GPS', price: 500 },
//             { name: 'Sunroof', price: 800 }
//           ]
//         }
//       ];

//       mockRedisCache.get.mock.mockImplementationOnce(() => Promise.resolve(null));
//       mockInventoryStorage.get.mock.mockImplementationOnce(() =>
//         Promise.resolve(JSON.stringify(complexInventory))
//       );

//       const result = await storeService.getInventory('test.com');

//       // Arrays get processed, but order may vary
//       assert.strictEqual(result?.meta.totalVehicles, 1);
//       assert.deepStrictEqual(result?.meta.make, ['Toyota']);
//       assert.ok(result?.meta['options.name']);
//       assert.ok(result?.meta['options.price']);
//     });

//     it('should handle null and undefined values', async () => {
//       const nullInventory = [
//         { make: 'Toyota', model: null, available: true }
//       ];

//       mockRedisCache.get.mock.mockImplementationOnce(() => Promise.resolve(null));
//       mockInventoryStorage.get.mock.mockImplementationOnce(() =>
//         Promise.resolve(JSON.stringify(nullInventory))
//       );

//       const result = await storeService.getInventory('test.com');

//       assert.deepStrictEqual(result?.meta, {
//         totalVehicles: 1,
//         make: ['Toyota'],
//         model: ['null'],
//         available: ['true']
//       });
//     });

//     it('should handle empty inventory', async () => {
//       mockRedisCache.get.mock.mockImplementationOnce(() => Promise.resolve(null));
//       mockInventoryStorage.get.mock.mockImplementationOnce(() =>
//         Promise.resolve(JSON.stringify([]))
//       );

//       const result = await storeService.getInventory('test.com');

//       assert.deepStrictEqual(result, {
//         inventory: [],
//         meta: { totalVehicles: 0 }
//       });
//     });

//     it('should handle items with different structures', async () => {
//       const mixedInventory = [
//         { make: 'Toyota', model: 'Camry', specs: { engine: '2.5L' } },
//         { make: 'Honda', color: 'red', features: ['GPS', 'Bluetooth'] },
//         { brand: 'BMW', model: 'X3' }
//       ];

//       mockRedisCache.get.mock.mockImplementationOnce(() => Promise.resolve(null));
//       mockInventoryStorage.get.mock.mockImplementationOnce(() =>
//         Promise.resolve(JSON.stringify(mixedInventory))
//       );

//       const result = await storeService.getInventory('test.com');

//       // Check key fields exist and have correct values
//       assert.strictEqual(result?.meta.totalVehicles, 3);
//       // Some vehicles might not have 'make' field (BMW has 'brand'), so check flexibly
//       assert.ok(Array.isArray(result?.meta.make));
//       assert.ok(result?.meta.make?.includes('Toyota'));
//       assert.ok(result?.meta.make?.includes('Honda'));
//       // Model array might include 'null' for Honda which doesn't have model
//       assert.ok(Array.isArray(result?.meta.model));
//       assert.ok(result?.meta.model?.includes('Camry'));
//       assert.ok(result?.meta.model?.includes('X3'));
//       // Brand array includes 'null' for cars without brand field
//       assert.ok(Array.isArray(result?.meta.brand));
//       assert.ok(result?.meta.brand?.includes('BMW'));
//     });
//   });
// });
