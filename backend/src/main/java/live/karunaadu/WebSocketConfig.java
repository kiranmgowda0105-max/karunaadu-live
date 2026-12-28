package live.karunaadu;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;
import org.springframework.web.socket.config.annotation.EnableWebSocket;
import org.springframework.web.socket.config.annotation.WebSocketConfigurer;
import org.springframework.web.socket.config.annotation.WebSocketHandlerRegistry;
import org.springframework.web.socket.server.standard.ServletServerContainerFactoryBean;

/** Connects each address to the class that handles it: /ws/city is the game, /ws/talk the voice test. */
@Configuration
@EnableWebSocket
public class WebSocketConfig implements WebSocketConfigurer {

	private static final int MAX_CLIP_BYTES = 1024 * 1024;
	private static final int MAX_TEXT_BYTES = 16 * 1024;
	// The page sends a ping every 25 seconds. Silence for this long means the phone is gone.
	private static final long MAX_SILENCE_MS = 150_000;

	private final VoiceSocketHandler voiceSocketHandler;
	private final CitySocketHandler citySocketHandler;
	private final OnlyOurGame game;

	public WebSocketConfig(VoiceSocketHandler voiceSocketHandler, CitySocketHandler citySocketHandler, OnlyOurGame game) {
		this.voiceSocketHandler = voiceSocketHandler;
		this.citySocketHandler = citySocketHandler;
		this.game = game;
	}

	@Override
	public void registerWebSocketHandlers(WebSocketHandlerRegistry registry) {
		registry.addHandler(voiceSocketHandler, "/ws/talk").setAllowedOrigins(game.links());
		registry.addHandler(citySocketHandler, "/ws/city").setAllowedOrigins(game.links());
	}

	/** The default limit is 8 KB, which is too small for a voice clip. */
	@Bean
	ServletServerContainerFactoryBean webSocketLimits() {
		ServletServerContainerFactoryBean limits = new ServletServerContainerFactoryBean();
		limits.setMaxBinaryMessageBufferSize(MAX_CLIP_BYTES);
		limits.setMaxTextMessageBufferSize(MAX_TEXT_BYTES);
		limits.setMaxSessionIdleTimeout(MAX_SILENCE_MS);
		return limits;
	}
}
