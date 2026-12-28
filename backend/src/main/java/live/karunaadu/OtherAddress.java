package live.karunaadu;

import java.time.Duration;

import org.springframework.context.annotation.Configuration;
import org.springframework.web.servlet.config.annotation.CorsRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/** The page may live at another address than this server. Browsers then ask us first if that page may read our answers. */
@Configuration
class OtherAddress implements WebMvcConfigurer {

	private final OnlyOurGame game;

	OtherAddress(OnlyOurGame game) {
		this.game = game;
	}

	@Override
	public void addCorsMappings(CorsRegistry registry) {
		// Without any address, Spring would allow everyone.
		if (game.links().length > 0) {
			registry.addMapping("/api/**").allowedOrigins(game.links()).allowedMethods("GET", "POST")
				.allowedHeaders("Content-Type", "X-Device").maxAge(Duration.ofHours(1).toSeconds());
		}
	}
}
