package live.karunaadu;

import java.io.IOException;
import java.util.Arrays;
import java.util.List;

import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Component;
import org.springframework.web.cors.CorsUtils;
import org.springframework.web.filter.OncePerRequestFilter;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * Only our own page may open a live line or send something that can cost Sarvam credit.
 * Every browser says which page it comes from (Origin) and a page can't change that. A program can lie about it,
 * so the limits for each player and each day stay important.
 */
@Component
class OnlyOurGame extends OncePerRequestFilter {

	private final List<String> links;

	/** Other addresses of the game, with commas. The address of this server itself is always fine. */
	OnlyOurGame(@Value("${game.links:}") String links) {
		this.links = Arrays.stream(links.split(",")).map(link -> link.strip().replaceAll("/+$", ""))
			.filter(link -> !link.isEmpty()).toList();
	}

	String[] links() {
		return links.toArray(String[]::new);
	}

	@Override
	protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
			throws ServletException, IOException {
		boolean guarded = request.getRequestURI().startsWith("/ws/")
				|| (request.getMethod().equals("POST") && request.getRequestURI().startsWith("/api/"));
		if (guarded && !isOurs(request)) {
			response.setStatus(HttpServletResponse.SC_FORBIDDEN);
			return;
		}
		chain.doFilter(request, response);
	}

	private boolean isOurs(HttpServletRequest request) {
		String origin = request.getHeader("Origin");
		return origin != null && (!CorsUtils.isCorsRequest(request) || links.contains(origin));
	}
}
