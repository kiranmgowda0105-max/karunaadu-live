package live.karunaadu;

import java.time.Duration;

import org.springframework.context.annotation.Configuration;
import org.springframework.http.CacheControl;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;

/**
 * The 3D people and the photos of surfaces are big and hardly ever change.
 * So browsers may keep them for a week. The page itself is still asked for on each visit.
 */
@Configuration
public class BigFiles implements WebMvcConfigurer {

	@Override
	public void addResourceHandlers(ResourceHandlerRegistry registry) {
		for (String folder : new String[] { "models", "textures" }) {
			registry.addResourceHandler("/" + folder + "/**")
					.addResourceLocations("classpath:/static/" + folder + "/")
					.setCacheControl(CacheControl.maxAge(Duration.ofDays(7)).cachePublic());
		}
	}
}
