"""
Turns OpenStreetMap data into the small files the game uses. Run by hand, never while playing.

  pip install shapely
  python scripts/map/build_map.py download   # asks the map server once, saves to scripts/map/raw
  python scripts/map/build_map.py            # writes frontend/src/game/map/*.json

Map data (c) OpenStreetMap contributors, ODbL. See CREDITS.md.

Each area is a real square of about 530 x 530 metres. Inside it the road shapes and building
outlines are real. We added three things: a ring road around each square, so no road just stops;
short straight roads that join the squares; and simple buildings along those added roads.
"""
import json, math, sys, random, collections, pathlib, urllib.request, urllib.parse
from shapely.geometry import Polygon, LineString, Point, MultiPolygon, box
from shapely.ops import unary_union, polygonize, linemerge
from shapely.strtree import STRtree
from shapely import affinity

HERE = pathlib.Path(__file__).parent
RAW = HERE / 'raw'
OUT = HERE.parent.parent / 'frontend/src/game/map'

# south, west, north, east
BOXES = {
    'centre': (12.9757, 77.5880, 12.9812, 77.5937), 'mgroad': (12.9722, 77.6035, 12.9777, 77.6092),
    'indiranagar': (12.9752, 77.6378, 12.9807, 77.6435), 'koramangala': (12.9318, 77.6265, 12.9373, 77.6322),
    'hsr': (12.9170, 77.6365, 12.9225, 77.6422), 'majestic': (12.9745, 77.5690, 12.9800, 77.5747),
}
# Where the middle of each square goes in the game. The directions are right, the distances are shorter.
PLACES = {
    'majestic': (-690, 0), 'centre': (0, 0), 'mgroad': (690, 90),
    'indiranagar': (1380, -20), 'koramangala': (1040, 760), 'hsr': (1380, 1460),
}
JOINS = [('majestic', 'centre', 'x', 30), ('centre', 'mgroad', 'x', 60), ('mgroad', 'indiranagar', 'x', 40),
         ('mgroad', 'koramangala', 'z', 865), ('indiranagar', 'koramangala', 'z', 1210), ('koramangala', 'hsr', 'z', 1210)]
HALF, RING, RING_HALF, JOIN_HALF = 262, 275, 5.0, 6.5
FOOTPATH = 2.6
MARGIN = RING_HALF + FOOTPATH + 17
# Half the width of a road, in metres: two-way, one-way.
WIDTHS = {'trunk': (7.5, 5), 'primary': (7, 4.8), 'secondary': (6.2, 4.6), 'tertiary': (5, 4), 'unclassified': (4.4, 3.8),
          'residential': (3.7, 3.5), 'living_street': (3.4, 3.2), 'link': (4, 3.8)}
GREEN = {'leisure': {'park', 'garden', 'pitch', 'playground', 'common'},
         'landuse': {'grass', 'recreation_ground', 'orchard', 'cemetery', 'forest', 'meadow'}, 'natural': {'wood', 'scrub'}}
rnd = random.Random(1)


def download():
    RAW.mkdir(exist_ok=True)
    for key, b in BOXES.items():
        if (RAW / f'{key}.json').exists():
            continue  # Delete the file to download it again.
        area = ','.join(map(str, b))
        parts = ''.join(f'nwr[{t}]({area});' for t in ('leisure', 'natural=water', 'amenity', 'tourism', 'historic', 'landuse', '"railway"="station"', 'shop'))
        query = f'[out:json][timeout:60];(way[highway]({area});nwr[building]({area});way[railway]({area});{parts});out body geom;'
        request = urllib.request.Request('https://overpass-api.de/api/interpreter',
                                         urllib.parse.urlencode({'data': query}).encode(), {'User-Agent': 'map-download-script/1.0'})
        (RAW / f'{key}.json').write_bytes(urllib.request.urlopen(request, timeout=90).read())
        print('downloaded', key)


def polygons(shape):
    """Every plain polygon inside any shape."""
    if shape.is_empty:
        return []
    if shape.geom_type == 'Polygon':
        return [shape]
    return [p for part in getattr(shape, 'geoms', []) for p in polygons(part)]


def lines(shape):
    if shape.is_empty:
        return []
    if shape.geom_type == 'LineString':
        return [shape]
    return [p for part in getattr(shape, 'geoms', []) for p in lines(part)]


class Patch:
    """One real square of the city, moved to its place in the game."""

    def __init__(self, key):
        self.key = key
        s, w, n, e = BOXES[key]
        self.lat, self.lon = (s + n) / 2, (w + e) / 2
        self.cx, self.cz = PLACES[key]
        self.square = box(self.cx - HALF, self.cz - HALF, self.cx + HALF, self.cz + HALF)
        self.items = json.loads((RAW / f'{key}.json').read_text(encoding='utf8'))['elements']

    def xy(self, p):
        return (self.cx + (p['lon'] - self.lon) * 111320 * math.cos(math.radians(self.lat)),
                self.cz - (p['lat'] - self.lat) * 110574)

    def shape(self, item):
        """The area an item covers, or None."""
        if item['type'] == 'way' and len(item.get('geometry', [])) > 3 and item['geometry'][0] == item['geometry'][-1]:
            return Polygon([self.xy(p) for p in item['geometry']]).buffer(0)
        if item['type'] == 'relation':
            parts = {'outer': [], 'inner': []}
            for m in item.get('members', []):
                if m['type'] == 'way' and len([p for p in m.get('geometry', []) if p]) > 1:
                    parts.setdefault(m['role'] or 'outer', []).append(LineString([self.xy(p) for p in m['geometry'] if p]))
            made = {k: unary_union(list(polygonize(linemerge(v) if len(v) > 1 else v))) for k, v in parts.items() if v}
            if 'outer' in made:
                return made['outer'].difference(made['inner']).buffer(0) if 'inner' in made else made['outer'].buffer(0)
        return None


class Roads:
    """The road network: corners (nodes) and the roads between them (edges)."""

    def __init__(self):
        self.edges = []  # [points, half, oneway, name]

    def add(self, points, half, oneway, name):
        points = [(round(x, 1), round(z, 1)) for x, z in points]
        points = [p for i, p in enumerate(points) if i == 0 or p != points[i - 1]]
        if len(points) > 1:
            self.edges.append([points, half, oneway, name])

    def split_everywhere(self):
        """Cuts roads wherever two of them share a point, so every crossing is a node."""
        seen = collections.Counter(p for e in self.edges for p in set(e[0]))
        ends = {p for e in self.edges for p in (e[0][0], e[0][-1])}
        cut = []
        for points, *rest in self.edges:
            start = 0
            for i in range(1, len(points)):
                if i == len(points) - 1 or seen[points[i]] > 1 or points[i] in ends:
                    cut.append([points[start:i + 1], *rest])
                    start = i
        self.edges = cut

    def neighbours(self):
        near = collections.defaultdict(list)
        for i, e in enumerate(self.edges):
            near[e[0][0]].append(i)
            near[e[0][-1]].append(i)
        return near

    def prune(self):
        """Removes dead ends, again and again until there are none, then keeps the biggest connected part."""
        while True:
            near = self.neighbours()
            dead = {i for ids in near.values() if len(ids) == 1 for i in ids}
            if not dead:
                break
            self.edges = [e for i, e in enumerate(self.edges) if i not in dead]
        near, best, left = self.neighbours(), set(), set(self.neighbours())
        while left:
            group, todo = set(), [left.pop()]
            while todo:
                n = todo.pop()
                if n in group:
                    continue
                group.add(n)
                todo += [q for i in near[n] for q in (self.edges[i][0][0], self.edges[i][0][-1])]
            left -= group
            best = max(best, group, key=len)
        self.edges = [e for e in self.edges if e[0][0] in best]

    def join_simple(self):
        """Where only two pieces of the same kind of road meet, makes them one road."""
        while True:
            near, done = self.neighbours(), True
            for node, ids in near.items():
                if len(ids) != 2 or ids[0] == ids[1]:
                    continue
                a, b = self.edges[ids[0]], self.edges[ids[1]]
                if a[2] != b[2] or a[1] != b[1]:
                    continue
                if a[0][-1] != node:
                    if a[2]:
                        a, b = b, a
                    else:
                        a = [a[0][::-1], *a[1:]]
                if a[0][-1] != node:
                    continue
                if b[0][0] != node:
                    if b[2]:
                        continue
                    b = [b[0][::-1], *b[1:]]
                if a[0][0] == b[0][-1]:
                    continue
                self.edges = [e for i, e in enumerate(self.edges) if i not in ids] + [[a[0] + b[0][1:], a[1], a[2], a[3] or b[3]]]
                done = False
                break
            if done:
                return

    def open_traps(self):
        """A one-way road that traffic could never leave, or never reach, becomes two-way."""
        for _ in range(20):
            forward, back = collections.defaultdict(set), collections.defaultdict(set)
            for p, _, oneway, _ in self.edges:
                forward[p[0]].add(p[-1]); back[p[-1]].add(p[0])
                if not oneway:
                    forward[p[-1]].add(p[0]); back[p[0]].add(p[-1])

            def reach(links, start):
                got, todo = set(), [start]
                while todo:
                    n = todo.pop()
                    if n not in got:
                        got.add(n)
                        todo += links[n]
                return got
            start = next(e[0][0] for e in self.edges if not e[2])
            good = reach(forward, start) & reach(back, start)
            bad = [e for e in self.edges if e[2] and not (e[0][0] in good and e[0][-1] in good)]
            if not bad:
                return
            for e in bad:
                e[2] = 0


def ring(cx, cz):
    """A square road with rounded corners."""
    r, c = RING, 24
    points = []
    for sx, sz, a in ((1, -1, -90), (1, 1, 0), (-1, 1, 90), (-1, -1, 180)):
        for step in range(5):
            t = math.radians(a + step * 22.5)
            points.append((cx + sx * (r - c) + c * math.cos(t), cz + sz * (r - c) + c * math.sin(t)))
    return points + [points[0]]


def insert_on_ring(ring_points, spots):
    """Adds the places where other roads meet the ring, in order."""
    line = LineString(ring_points)
    marked = [(line.project(Point(p)), p) for p in ring_points[:-1]] + [(line.project(Point(p)), p) for p in spots]
    marked.sort()
    out = [p for _, p in marked]
    return out + [out[0]]


def build_roads(patches):
    roads = Roads()
    joins = collections.defaultdict(list)
    for a, b, axis, at in JOINS:
        (ax, az), (bx, bz) = PLACES[a], PLACES[b]
        if axis == 'x':
            start, end = (min(ax, bx) + RING, at), (max(ax, bx) - RING, at)
        else:
            start, end = (at, min(az, bz) + RING), (at, max(az, bz) - RING)
        joins[a].append(start if (ax < bx if axis == 'x' else az < bz) else end)
        joins[b].append(end if (ax < bx if axis == 'x' else az < bz) else start)
        roads.add([start, end], JOIN_HALF, 0, '')
    for patch in patches:
        spots = list(joins[patch.key])
        for item in patch.items:
            tags = item.get('tags', {})
            kind = tags.get('highway', '')
            kind = 'link' if kind.endswith('_link') else kind
            if kind not in WIDTHS or tags.get('tunnel') in ('yes', 'building_passage') or tags.get('area') == 'yes':
                continue
            oneway = 1 if tags.get('oneway') in ('yes', '1', 'true') or tags.get('junction') == 'roundabout' else -1 if tags.get('oneway') == '-1' else 0
            points = [patch.xy(p) for p in item['geometry']]
            if oneway == -1:
                points, oneway = points[::-1], 1
            half = WIDTHS[kind][oneway]
            for piece in lines(LineString(points).intersection(patch.square)):
                piece = list(piece.coords)
                for end in (0, -1):
                    x, z = piece[end]
                    dx, dz = x - patch.cx, z - patch.cz
                    if max(abs(dx), abs(dz)) < HALF - 0.05:
                        continue
                    # The road was cut at the edge of the square. Carry it on to the ring road.
                    limit = RING - 24
                    if abs(dx) >= abs(dz):
                        spot = (patch.cx + math.copysign(RING, dx), patch.cz + max(-limit, min(limit, dz)))
                    else:
                        spot = (patch.cx + max(-limit, min(limit, dx)), patch.cz + math.copysign(RING, dz))
                    same = next((s for s in spots if math.dist(s, spot) < 9), None)
                    spot = same or (round(spot[0], 1), round(spot[1], 1))
                    if not same:
                        spots.append(spot)
                    piece = [spot] + piece if end == 0 else piece + [spot]
                roads.add(piece, half, oneway, '|'.join((tags.get('name:en') or tags.get('name') or '', tags.get('name:kn', ''))))
        roads.add(insert_on_ring(ring(patch.cx, patch.cz), spots), RING_HALF, 0, 'Ring Road|ವರ್ತುಲ ರಸ್ತೆ')
    roads.split_everywhere()
    roads.prune()
    roads.join_simple()
    roads.prune()
    for e in roads.edges:
        e[0] = [(round(x, 1), round(z, 1)) for x, z in LineString(e[0]).simplify(0.35).coords]
    # A road that starts and ends at the same corner would confuse the traffic, so cut it in two.
    for e in list(roads.edges):
        if e[0][0] == e[0][-1]:
            m = len(e[0]) // 2
            roads.edges.remove(e)
            roads.edges += [[e[0][:m + 1], *e[1:]], [e[0][m:], *e[1:]]]
    roads.open_traps()
    return roads


RELIGIONS = {'hindu', 'christian', 'muslim', 'jain', 'sikh', 'buddhist'}


def kind_of(tags, inside, area, levels, main, patch):
    """What sort of building this is. Real tags first, then a sensible guess from its size and street."""
    amenity, use = tags.get('amenity', ''), tags.get('building', '')
    if amenity == 'place_of_worship' or use in ('temple', 'church', 'mosque', 'chapel', 'cathedral'):
        r = tags.get('religion', {'temple': 'hindu', 'mosque': 'muslim'}.get(use, 'christian' if use in ('church', 'chapel', 'cathedral') else 'hindu'))
        return r if r in RELIGIONS else 'hindu'
    for t in inside:
        if t.get('amenity') == 'place_of_worship' and area < 900:
            return t['religion'] if t.get('religion') in RELIGIONS else 'hindu'
    if amenity in ('courthouse', 'townhall', 'police', 'post_office', 'library') or use in ('government', 'public', 'civic'):
        return 'government'
    if amenity in ('school', 'college', 'hospital') or use in ('school', 'college', 'hospital'):
        return 'school'
    if use in ('train_station', 'transportation') or tags.get('railway') == 'station':
        return 'station'
    if use in ('roof', 'carport'):
        return 'roof'
    if tags.get('tourism') in ('hotel', 'guest_house') or use == 'hotel' or any(t.get('tourism') in ('hotel', 'motel', 'hostel') for t in inside):
        return 'hotel'
    shops = sum('shop' in t or t.get('amenity') in ('restaurant', 'cafe', 'fast_food', 'bank', 'pharmacy') for t in inside)
    if use in ('office', 'commercial') and area > 350 or area > 1100 and patch not in ('koramangala', 'hsr'):
        return 'office'
    if use == 'apartments' or levels >= 5 or area > 450:
        return 'office' if main and area > 420 and rnd.random() < 0.4 else 'apartment'
    if patch == 'majestic' and area > 130:
        return 'market' if rnd.random() < 0.6 else 'hotel'
    if use == 'retail' and area > 350:
        return 'market'
    if main or shops:
        return 'cafe' if area < 260 and rnd.random() < 0.16 else 'shops'
    return 'house' if area < 330 else 'apartment'


STOREYS = {'house': (1, 3), 'shops': (2, 4), 'cafe': (2, 3), 'apartment': (3, 6), 'office': (5, 9), 'hotel': (4, 7), 'market': (2, 3),
           'government': (2, 3), 'school': (2, 3), 'station': (2, 2), 'roof': (1, 1)}


def clean_outline(shape):
    """The biggest piece, without tiny corners."""
    pieces = polygons(shape)
    if not pieces:
        return None
    piece = max(pieces, key=lambda p: p.area)
    piece = Polygon(piece.exterior).simplify(0.45)
    return piece if piece.is_valid and piece.area > 14 and len(piece.exterior.coords) > 3 else None


def d(value):
    """Decimetres as whole numbers keep the files small."""
    return round(value * 10)


def flat(points):
    return [v for x, z in points for v in (d(x), d(z))]


def rings(shape, simplify=0.15, smallest=2):
    """Polygons as [outline, hole, hole...]."""
    out = []
    for p in polygons(shape.simplify(simplify)):
        if p.area > smallest:
            out.append([flat(p.exterior.coords[:-1])] + [flat(h.coords[:-1]) for h in p.interiors if Polygon(h).area > 1])
    return out


def main():
    patches = [Patch(k) for k in PLACES]
    roads = build_roads(patches)
    surface = unary_union([LineString(p).buffer(h, quad_segs=5) for p, h, _, _ in roads.edges])
    # Growing and shrinking again rounds the inner corners and fills thin gaps between two carriageways.
    surface = surface.buffer(3.5, quad_segs=4).buffer(-3.5, quad_segs=4)
    paths = surface.buffer(FOOTPATH, quad_segs=3)
    land = unary_union([box(x - RING - MARGIN, z - RING - MARGIN, x + RING + MARGIN, z + RING + MARGIN) for x, z in PLACES.values()]
                       + [LineString(e[0]).buffer(JOIN_HALF + FOOTPATH + 17, cap_style='flat') for e in roads.edges if e[1] == JOIN_HALF])
    main_roads = unary_union([LineString(p).buffer(h + 9) for p, h, _, _ in roads.edges if h >= 4.6])
    OUT.mkdir(exist_ok=True)

    nodes, index = [], {}
    def node(p):
        if p not in index:
            index[p] = len(nodes)
            nodes.append(p)
        return index[p]
    names = sorted({e[3] for e in roads.edges})
    network = {'nodes': None, 'names': names, 'land': rings(land)[0][0],
               'edges': [[node(p[0]), node(p[-1]), d(h), one, names.index(name), flat(p[1:-1])] for p, h, one, name in roads.edges]}
    network['nodes'] = flat(nodes)
    # Fine rounding for the roads: a few centimetres of error would show at the kerb.
    (OUT / 'network.json').write_text(json.dumps(network, separators=(',', ':'), ensure_ascii=False), encoding='utf8')

    for patch in patches:
        zone = box(patch.cx - RING - MARGIN - 70, patch.cz - RING - MARGIN - 70, patch.cx + RING + MARGIN + 70, patch.cz + RING + MARGIN + 70)
        nodes_in = [(Point(patch.xy(i)), i['tags']) for i in patch.items if i['type'] == 'node' and i.get('tags')]
        greens, waters, buildings, places, rails = [], [], [], [], []
        shapes = []
        for item in patch.items:
            tags = item.get('tags', {})
            if tags.get('railway') in ('rail', 'subway', 'light_rail') and item['type'] == 'way':
                under = tags.get('tunnel') == 'yes' or tags.get('location') == 'underground' or tags.get('layer', '0').startswith('-')
                if not under:
                    for piece in lines(LineString([patch.xy(p) for p in item['geometry']]).intersection(patch.square.buffer(8))):
                        rails.append([0 if tags['railway'] == 'rail' else 1, flat(piece.simplify(0.3).coords)])
            shape = patch.shape(item)
            if shape is None or shape.is_empty:
                continue
            if any(tags.get(k) in v for k, v in GREEN.items()):
                greens.append(shape)
            if tags.get('natural') == 'water':
                waters.append(shape)
            if tags.get('building') and tags['building'] not in ('no', 'construction') and shape.area < 40000:
                shapes.append((shape, tags))
        water = unary_union(waters).intersection(patch.square).difference(paths.buffer(3)) if waters else Polygon()
        taken = []
        shapes.sort(key=lambda s: -s[0].area)
        used_nodes = set()
        for shape, tags in shapes:
            if not patch.square.buffer(4).contains(shape.centroid):
                continue
            whole = shape.area
            shape = shape.difference(paths.buffer(0.15)).difference(water)
            for other in taken:
                if other.intersects(shape):
                    shape = shape.difference(other.buffer(0.05))
            shape = clean_outline(shape)
            if shape is None or shape.area < whole * 0.35:
                continue
            taken.append(shape)
            grown = shape.buffer(1.5)
            inside = []
            for n, (point, t) in enumerate(nodes_in):
                if grown.contains(point):
                    inside.append(t)
                    used_nodes.add(n)
            try:
                levels = int(float(tags.get('building:levels', 0)))
            except ValueError:
                levels = 0
            kind = kind_of(tags, inside, shape.area, levels, main_roads.intersects(shape), patch.key)
            name = tags.get('name:en') or tags.get('name') or ''
            if kind in RELIGIONS:
                name = name or next((t.get('name:en') or t.get('name') or '' for t in inside if t.get('amenity') == 'place_of_worship'), '')
            elif kind not in ('government', 'station') and not (kind == 'roof' and name):
                name = ''  # Real business names are left out. The game invents its own.
            if not levels:
                low, high = STOREYS.get(kind, (1, 1))
                levels = rnd.randint(low, high)
            buildings.append((shape, kind, min(levels, 14), name))
        # Places of worship that are only a dot on the map get a small building of their own.
        for n, (point, t) in enumerate(nodes_in):
            if t.get('amenity') == 'place_of_worship' and n not in used_nodes and patch.square.contains(point):
                spot = box(point.x - 3.5, point.y - 4, point.x + 3.5, point.y + 4)
                if not spot.intersects(paths) and not any(spot.intersects(b) for b in taken):
                    kind = t['religion'] if t.get('religion') in RELIGIONS else 'hindu'
                    buildings.append((spot, kind, 1, t.get('name:en') or t.get('name') or ''))
                    taken.append(spot)
        # Our own simple buildings along the outside of the ring and beside the connecting roads.
        blocked = unary_union([paths.buffer(0.2)])
        added = [LineString(p) for p, h, _, name in roads.edges if (name.startswith('Ring Road') or h == JOIN_HALF) and zone.contains(LineString(p).centroid)]
        for line in added:
            half = RING_HALF if patch.square.buffer(RING - HALF + 3, join_style='mitre').contains(line) else JOIN_HALF
            at = 3
            while at < line.length - 8:
                width, depth = rnd.uniform(10, 19), rnd.uniform(9, 12.5)
                p, q = line.interpolate(at + width / 2 - 0.5), line.interpolate(at + width / 2 + 0.5)
                turn = math.atan2(q.y - p.y, q.x - p.x)
                for side in (1, -1):
                    out = half + FOOTPATH + 0.4 + depth / 2
                    c = (p.x - math.sin(turn) * out * side, p.y + math.cos(turn) * out * side)
                    plot = affinity.rotate(box(c[0] - width / 2, c[1] - depth / 2, c[0] + width / 2, c[1] + depth / 2), math.degrees(turn), c)
                    outside = max(abs(c[0] - patch.cx), abs(c[1] - patch.cz)) > RING
                    if (outside or half == JOIN_HALF) and land.contains(plot) and not plot.intersects(blocked) and not any(plot.intersects(b) for b in taken[-60:]):
                        if min(math.dist(c, v) for v in PLACES.values()) < math.dist(c, PLACES[patch.key]) - 1:
                            continue  # The other square builds this one.
                        kind = rnd.choice(['shops', 'shops', 'house', 'apartment', 'cafe'] if patch.key != 'majestic' else ['shops', 'market', 'hotel'])
                        buildings.append((plot, kind, rnd.randint(*STOREYS[kind]), ''))
                        taken.append(plot)
                at += width + rnd.uniform(1.2, 4)

        rows = []
        for shape, kind, levels, name in buildings:
            points = list(shape.exterior.coords)[:-1]
            if not shape.exterior.is_ccw:
                points = points[::-1]
            street = []
            for i, a in enumerate(points):
                b = points[(i + 1) % len(points)]
                length = math.dist(a, b)
                if length < 2.8:
                    continue
                # A point just outside the middle of this wall. Is there a footpath close by?
                nx, nz = (b[1] - a[1]) / length, -(b[0] - a[0]) / length
                probe = Point((a[0] + b[0]) / 2 + nx * 0.6, (a[1] + b[1]) / 2 + nz * 0.6)
                far = paths.distance(probe)
                view = LineString([probe, (probe.x + nx * 7, probe.y + nz * 7)])
                if view.intersects(paths) and far < 7:
                    street.append((far, i))
            rows.append([kind, levels, flat(points), [i for _, i in sorted(street)], name])
        for point, t in nodes_in:
            label = t.get('name:en') or t.get('name')
            if label and (t.get('railway') == 'station' or t.get('historic') == 'memorial') and patch.square.contains(point):
                places.append([t.get('railway') or 'memorial', d(point.x), d(point.y), label])
        inside_paths = paths.intersection(zone)
        solid = unary_union([b.buffer(0.05) for b in taken]) if taken else Polygon()
        green = unary_union(greens).intersection(patch.square).difference(inside_paths).difference(water).difference(solid) if greens else Polygon()
        mine = lambda g: rings(g.intersection(owner(patch, land)))
        data = {'roads': mine(surface), 'paths': mine(paths.difference(surface)), 'land': rings(owner(patch, land).difference(surface.buffer(0.3)).difference(water)), 'green': rings(green, 0.4, 12),
                'water': rings(water, 0.5, 12), 'buildings': rows, 'rails': rails, 'places': places}
        text = json.dumps(data, separators=(',', ':'), ensure_ascii=False)
        (OUT / f'{patch.key}.json').write_text(text, encoding='utf8')
        print(patch.key, len(text) // 1024, 'KB', dict(collections.Counter(r[0] for r in rows)), 'green', round(green.area), 'water', round(water.area), 'rails', len(rails), 'no street', sum(not r[3] for r in rows))
        print('   named:', [(r[0], r[4]) for r in rows if r[4]], places)
    print('nodes', len(nodes), 'edges', len(roads.edges), 'km', round(sum(LineString(e[0]).length for e in roads.edges) / 1000, 1))


def owner(patch, land):
    """The part of the land that belongs to this square. The connecting roads are shared half and half."""
    x, z = PLACES[patch.key]
    r = RING + MARGIN
    mine = box(x - r, z - r, x + r, z + r)
    others = [box(ox - r, oz - r, ox + r, oz + r) for k, (ox, oz) in PLACES.items() if k != patch.key]
    rest = land.difference(unary_union([mine] + others))
    for piece in polygons(rest):
        c = piece.centroid
        closest = sorted(PLACES, key=lambda k: max(abs(PLACES[k][0] - c.x), abs(PLACES[k][1] - c.y)))[0]
        if closest == patch.key:
            mine = unary_union([mine, piece])
    return mine.intersection(land)


if __name__ == '__main__':
    download() if 'download' in sys.argv else main()
