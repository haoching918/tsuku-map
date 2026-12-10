import copy
import unittest
from pathlib import Path
import prepare_data as p

ROOT = Path(__file__).resolve().parents[1]

class DataTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.data = p.read_sources(ROOT)
        cls.layers = p.convert_layers(cls.data)
        cls.compiled = p.compile_routes(cls.data)

    def test_wgs84_geometry_not_xy_attributes(self):
        f = self.layers['nodes.geojson']['features'][0]
        self.assertTrue(140 < f['geometry']['coordinates'][0] < 141)
        self.assertEqual(len(self.layers['places.geojson']['features']), 46)
        self.assertEqual(f['properties']['name'], '北出入口')

    def test_polygon_check_and_truncated_status_preserved(self):
        fs = self.layers['rooms.geojson']['features']
        self.assertEqual({f['properties']['id'] for f in fs if f['properties']['boundaryCheck']}, {'3A201','LNG2F','3A301','3A302'})
        self.assertEqual(len(self.data['encodingWarnings']), 4)
        self.assertTrue(all(w['rawHex'] for w in self.data['encodingWarnings']))

    def route(self, origin, destination, rank=1):
        return next(r for r in self.compiled['routes'] if r['originId']==origin and r['destinationId']==destination and r['rank']==rank)

    def test_same_floor_route_32_seconds(self):
        r=self.route('3A102','3A101')
        self.assertEqual((r['sourceTimeSeconds'],r['sourceLengthM'],len(r['pathIds'])),(32,38.9,6))

    def test_stairs_route_62_seconds(self):
        r=self.route('3A102','3A201')
        self.assertEqual(r['sourceTimeSeconds'],62)
        ts=[s for s in self.compiled['segments']['features'] if s['properties']['routeId']==r['id'] and s['properties']['kind']=='transition']
        self.assertEqual(len(ts),1)
        self.assertEqual((ts[0]['properties']['fromFloor'],ts[0]['properties']['toFloor']),('1F','2F'))
        self.assertEqual(ts[0]['geometry']['type'],'Point')

    def test_elevator_alternative_76_seconds(self):
        r=self.route('3A102','3A201',2)
        self.assertEqual((r['sourceTimeSeconds'],r['elevatorCount']), (76,1))

    def test_all_routes_resolve(self):
        self.assertEqual(len(self.compiled['routes']),4106)
        self.assertEqual(sum(r['rank']==1 for r in self.compiled['routes']),2070)
        self.assertEqual(len(self.data['vertical']),14)
        self.assertEqual(len(self.data['points']),129)

    def test_symmetric_routes_reverse_nodes_and_floor_transitions(self):
        forward=self.route('3A102','3A201')
        backward=self.route('3A201','3A102')
        self.assertEqual(backward['pathIds'],list(reversed(forward['pathIds'])))
        self.assertEqual(backward['sourceTimeSeconds'],forward['sourceTimeSeconds'])
        self.assertTrue(backward['assumedSymmetric'])
        transitions=[f for f in self.compiled['segments']['features'] if f['properties']['routeId']==backward['id'] and f['properties']['kind']=='transition']
        self.assertEqual((transitions[0]['properties']['fromFloor'],transitions[0]['properties']['toFloor']),('2F','1F'))

    def test_symmetric_alternative_and_missing_alternative(self):
        self.assertEqual(self.route('3A201','3A102',2)['sourceTimeSeconds'],76)
        matches=[r for r in self.compiled['routes'] if r['originId']=='3A113' and r['destinationId']=='3A103']
        self.assertEqual(len(matches),1)

    def test_unresolved_path_fails(self):
        data=copy.deepcopy(self.data)
        data['routes'][0]['path']='3A102 > unknown > 3A101'
        with self.assertRaisesRegex(ValueError,'unknown'):
            p.compile_routes(data)

    def test_duplicate_pair_is_not_silently_selected(self):
        data=copy.deepcopy(self.data)
        data['edges'].append(data['edges'][0])
        with self.assertRaisesRegex(ValueError,'[Aa]mbiguous'):
            p.compile_routes(data)

    def test_invalid_cost_fails(self):
        data=copy.deepcopy(self.data)
        data['routes'][0]['sec']='nan'
        with self.assertRaises(ValueError): p.compile_routes(data)

    def test_geometry_is_oriented_to_path(self):
        points=self.data['points']
        for f in self.compiled['segments']['features']:
            if f['geometry']['type']=='LineString':
                self.assertLess(p.distance_m(f['geometry']['coordinates'][0],points[f['properties']['fromId']]['coordinates']),.5)

if __name__=='__main__': unittest.main()
