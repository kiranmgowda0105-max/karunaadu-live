package live.karunaadu;

import static org.assertj.core.api.Assertions.assertThat;

import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;

import org.junit.jupiter.api.Test;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.web.server.LocalServerPort;
import org.springframework.test.context.ActiveProfiles;

@SpringBootTest(webEnvironment = SpringBootTest.WebEnvironment.RANDOM_PORT)
@ActiveProfiles("fake")
class OldPagesTests {

	@LocalServerPort
	private int port;

	private HttpResponse<String> get(String path) throws Exception {
		return HttpClient.newHttpClient().send(HttpRequest.newBuilder(URI.create("http://localhost:" + port + path)).build(),
				HttpResponse.BodyHandlers.ofString());
	}

	@Test
	void codeThatIsGoneBecomesARepairThatIsNeverSaved() throws Exception {
		var reply = get("/assets/index-Old123.js");
		assertThat(reply.statusCode()).isEqualTo(200);
		assertThat(reply.headers().firstValue("Content-Type").orElse("")).startsWith("text/javascript");
		assertThat(reply.headers().firstValue("Cache-Control")).contains("no-store");
		assertThat(reply.body()).contains("location.reload()");
	}

	@Test
	void otherMissingFilesAreStillMissing() throws Exception {
		assertThat(get("/assets/old.css").statusCode()).isEqualTo(404);
		assertThat(get("/nothing").statusCode()).isEqualTo(404);
	}

	@Test
	void onlyOldPagesForgetWhatTheySaved() throws Exception {
		assertThat(get("/api/lines").headers().firstValue("Clear-Site-Data")).contains("\"cache\"");
		assertThat(get("/api/lines?page=2").headers().firstValue("Clear-Site-Data")).isEmpty();
	}
}
