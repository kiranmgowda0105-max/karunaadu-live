package live.karunaadu;

import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;

/**
 * The vehicles of one room that somebody has taken. All others still stand where every browser puts them.
 * Only City uses it, one thread at a time, so of two players who press F at the same moment one is always first.
 */
class Vehicles {

	/** What a browser asks for: which vehicle, and where it saw it. */
	record Claim(String id, String kind, int paint, double x, double z, double heading) {
	}

	/** Where a vehicle is. driver is null while it stands free. */
	static class Vehicle {
		final String id;
		final String kind;
		final int paint;
		double x;
		double z;
		double heading;
		Player driver;

		Vehicle(Claim claim) {
			this.id = claim.id();
			this.kind = claim.kind();
			this.paint = claim.paint();
			moveTo(claim.x(), claim.z(), claim.heading());
		}

		void moveTo(double x, double z, double heading) {
			this.x = x;
			this.z = z;
			this.heading = heading;
		}

		Map<String, Object> card() {
			return Map.of("id", id, "kind", kind, "paint", paint, "x", x, "z", z, "heading", heading, "driver",
					driver == null ? "" : driver.id);
		}
	}

	/** Enough for a full room. After that, the ones that were left alone longest are forgotten. */
	private static final int MOST = 60;
	/** You can call a passing vehicle from the footpath, and it moves a little before we know. */
	private static final double REACH = 16;

	/** In the order in which they were last taken. */
	private final Map<String, Vehicle> all = new LinkedHashMap<>();

	/** Gives the vehicle to the player, or throws if someone else has it. */
	Vehicle take(Player player, Claim claim) {
		Vehicle vehicle = all.get(claim.id());
		if (vehicle == null) {
			vehicle = new Vehicle(claim);
		}
		if (vehicle.driver != null && vehicle.driver != player) {
			throw new VoiceException(vehicle.driver.name + " got it first.");
		}
		// The driver of a vehicle may be anywhere: after a lost connection they ask for it again.
		if (vehicle.driver == null && Math.hypot(vehicle.x - player.spot.x(), vehicle.z - player.spot.z()) > REACH) {
			throw new VoiceException("Go closer to it first.");
		}
		vehicle.driver = player;
		all.remove(vehicle.id);
		all.put(vehicle.id, vehicle);
		return vehicle;
	}

	/** The one this player drives, or null. */
	Vehicle drivenBy(Player player) {
		return all.values().stream().filter(v -> v.driver == player).findFirst().orElse(null);
	}

	/** Removes one that nobody has used for a long time, when there are too many. Returns its id, or null. */
	String forgetOne() {
		if (all.size() <= MOST) {
			return null;
		}
		String id = all.values().stream().filter(v -> v.driver == null).findFirst().map(v -> v.id).orElse(null);
		all.remove(id);
		return id;
	}

	List<Object> cards() {
		return all.values().stream().<Object>map(Vehicle::card).toList();
	}
}
