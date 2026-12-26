# DocsDoctor CLI image — score READMEs in any pipeline, no Python setup.
#
#   docker build -t docsdoctor .
#   docker run --rm -v "$PWD:/work" docsdoctor README.md --min-score 80
#
# Exit code is the CLI's: 0 = pass, 1 = below --min-score, 2 = unreadable.
# The web app itself is static (open index.html or serve the folder);
# this image packages only the dependency-free Python CLI.
FROM python:3.12-slim

LABEL org.opencontainers.image.title="DocsDoctor CLI" \
      org.opencontainers.image.description="README structure scorer: 10 checks, 100 points, CI exit code" \
      org.opencontainers.image.licenses="MIT" \
      org.opencontainers.image.source="https://github.com/mohanrathodmr/docs-doctor"

WORKDIR /work
COPY cli/docsdoctor.py /usr/local/bin/docsdoctor
RUN chmod 0755 /usr/local/bin/docsdoctor \
 && useradd --create-home --uid 10001 docsdoctor
USER docsdoctor

ENTRYPOINT ["docsdoctor"]
CMD ["--help"]
