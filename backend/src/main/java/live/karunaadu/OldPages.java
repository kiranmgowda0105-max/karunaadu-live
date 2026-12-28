package live.karunaadu;

import java.io.IOException;

import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.stereotype.Component;
import org.springframework.web.bind.annotation.ControllerAdvice;
import org.springframework.web.bind.annotation.ExceptionHandler;
import org.springframework.web.filter.OncePerRequestFilter;
import org.springframework.web.servlet.resource.NoResourceFoundException;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;

/**
 * Early versions did not tell browsers to ask for the page again, so some still open a saved, old one.
 * We can't reach that page, but it asks us for things, and our answers repair it.
 */
final class OldPages {

	/** Fetches the page past the saved copy, which also replaces that copy, and opens it. At most once a minute. */
	private static final String REPAIR = """
			const key = 'karunaadu-repaired', last = Number(sessionStorage.getItem(key) ?? 0)
			if (Date.now() - last > 60000) {
			  sessionStorage.setItem(key, String(Date.now()))
			  fetch(location.href, { cache: 'reload' }).finally(() => location.reload())
			}
			""";

	private OldPages() {
	}

	/** An old page asks for code that is gone. It gets the repair instead, and runs it. */
	@ControllerAdvice
	static class MissingCode {

		@ExceptionHandler(NoResourceFoundException.class)
		ResponseEntity<String> repair(NoResourceFoundException missing, HttpServletRequest request) throws NoResourceFoundException {
			String path = request.getRequestURI();
			if (!path.startsWith("/assets/") || !path.endsWith(".js")) throw missing;
			return ResponseEntity.ok().contentType(MediaType.valueOf("text/javascript")).cacheControl(CacheControl.noStore()).body(REPAIR);
		}
	}

	/** An old page that still has all its code runs as before, but forgets it, so the next visit is new. */
	@Component
	static class ForgetOldCode extends OncePerRequestFilter {

		@Override
		protected void doFilterInternal(HttpServletRequest request, HttpServletResponse response, FilterChain chain)
				throws ServletException, IOException {
			// Pages of today ask for /api/lines?page=2.
			if (request.getRequestURI().equals("/api/lines") && request.getQueryString() == null) {
				response.setHeader("Clear-Site-Data", "\"cache\"");
			}
			chain.doFilter(request, response);
		}
	}
}
