package live.karunaadu;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.util.Base64;
import java.util.Map;
import java.util.TreeMap;
import java.util.UUID;

import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;

/**
 * Keeps scores without a database. The player's browser stores the card, like a stamped loyalty card.
 * The stamp is made with a secret that only the server knows, so a changed card is not accepted.
 * A card looks like "auto:90,coffee:120.STAMP".
 */
@Component
class ScoreCard {

	private final SecretKeySpec secret;

	/** Without SCORE_SECRET we invent one, and then old cards stop working when the server restarts. */
	ScoreCard(@Value("${score.secret:}") String secret) {
		String used = secret.isBlank() ? UUID.randomUUID().toString() : secret;
		this.secret = new SecretKeySpec(used.getBytes(StandardCharsets.UTF_8), "HmacSHA256");
	}

	/** The best points of each mission. Empty for a new, broken or changed card. */
	Map<String, Integer> read(String card) {
		Map<String, Integer> best = new TreeMap<>();
		if (card == null || card.length() > 8000 || !card.matches("([a-z0-9-]+:\\d{1,4},?)+\\.[\\w-]+")) {
			return best;
		}
		String[] parts = card.split("\\.");
		if (!MessageDigest.isEqual(stamp(parts[0]).getBytes(StandardCharsets.US_ASCII),
				parts[1].getBytes(StandardCharsets.US_ASCII))) {
			return best;
		}
		for (String each : parts[0].split(",")) {
			String[] pair = each.split(":");
			best.put(pair[0], Integer.valueOf(pair[1]));
		}
		return best;
	}

	String write(Map<String, Integer> best) {
		StringBuilder text = new StringBuilder();
		new TreeMap<>(best).forEach((mission, points) -> text.append(text.isEmpty() ? "" : ",").append(mission).append(':')
			.append(points));
		return text + "." + stamp(text.toString());
	}

	private String stamp(String text) {
		try {
			Mac mac = Mac.getInstance("HmacSHA256");
			mac.init(secret);
			return Base64.getUrlEncoder().withoutPadding()
				.encodeToString(mac.doFinal(text.getBytes(StandardCharsets.UTF_8)));
		}
		catch (GeneralSecurityException e) {
			throw new IllegalStateException(e);
		}
	}
}
