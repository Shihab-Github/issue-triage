package main

import (
	"context"
	"encoding/json"
	"errors"
	"flag"
	"fmt"
	"net/http"
	"net/url"
	"os"
	"path/filepath"
	"strconv"
	"strings"
	"time"

	"github.com/shihab-github/issue-triage/internal/dataset"
	"github.com/shihab-github/issue-triage/internal/triage"
)

// maxPages stops the loop from paging forever if a label has very many issues.
const maxPages = 10

// classSource connects one label used by the repo (for example "type: bug")
// to one of our own labels (for example triage.LabelBug).
type classSource struct {
	repoLabel string
	label     triage.Label
}

// githubLabel is the part of a GitHub label we care about.
type githubLabel struct {
	Name string `json:"name"`
}

// githubIssue is the part of GitHub's issue JSON we care about.
type githubIssue struct {
	Number      int           `json:"number"`
	Title       string        `json:"title"`
	Body        string        `json:"body"`
	HTMLURL     string        `json:"html_url"`
	Labels      []githubLabel `json:"labels"`
	PullRequest *struct{}     `json:"pull_request"`
}

func main() {
	err := run()
	if err != nil {
		fmt.Fprintln(os.Stderr, "error:", err)
		os.Exit(1)
	}
}

func run() error {
	repo := flag.String("repo", "chartjs/Chart.js", "GitHub repository as owner/name")
	bugLabel := flag.String("bug", "type: bug", "repo label that means bug")
	featureLabel := flag.String("feature", "type: enhancement", "repo label that means feature")
	questionLabel := flag.String("question", "type: support", "repo label that means question")
	perClass := flag.Int("per-class", 25, "number of issues to collect per class")
	outPath := flag.String("out", "data/issues.jsonl", "output JSONL file")
	onlyFlag := flag.String("only", "", "comma-separated classes to fetch (bug, feature, question); empty means all")
	skipPath := flag.String("skip", "", "JSONL file whose issues must not be fetched again")
	force := flag.Bool("force", false, "overwrite the output file if it already exists")
	flag.Parse()

	sources := []classSource{
		{repoLabel: *bugLabel, label: triage.LabelBug},
		{repoLabel: *featureLabel, label: triage.LabelFeature},
		{repoLabel: *questionLabel, label: triage.LabelQuestion},
	}

	wanted, err := parseOnly(*onlyFlag)
	if err != nil {
		return err
	}

	skipNumbers, err := loadSkipNumbers(*skipPath)
	if err != nil {
		return err
	}

	err = checkOutputPath(*outPath, *force)
	if err != nil {
		return err
	}

	ctx, cancel := context.WithTimeout(context.Background(), 2*time.Minute)
	defer cancel()

	// Optional. Without a token GitHub allows 60 requests per hour,
	// which is plenty for this program.
	token := os.Getenv("GITHUB_TOKEN")

	httpClient := &http.Client{Timeout: 20 * time.Second}

	var all []dataset.Example

	for _, source := range sources {
		if !wanted[source.label] {
			continue
		}

		examples, err := fetchClass(ctx, httpClient, token, *repo, source, sources, skipNumbers, *perClass)
		if err != nil {
			return fmt.Errorf("fetch label %q: %w", source.repoLabel, err)
		}

		fmt.Printf("%-10s %-22s %d issues\n", source.label, source.repoLabel, len(examples))
		if len(examples) < *perClass {
			fmt.Printf("  warning: wanted %d, found only %d\n", *perClass, len(examples))
		}

		all = append(all, examples...)
	}

	err = os.MkdirAll(filepath.Dir(*outPath), 0o755)
	if err != nil {
		return fmt.Errorf("create output directory: %w", err)
	}

	err = dataset.WriteJSONL(*outPath, all)
	if err != nil {
		return fmt.Errorf("write dataset: %w", err)
	}

	fmt.Printf("wrote %d issues to %s\n", len(all), *outPath)
	return nil
}

// parseOnly turns the -only flag into a set of wanted classes.
// An empty value means all three classes.
func parseOnly(text string) (map[triage.Label]bool, error) {
	wanted := map[triage.Label]bool{}

	if strings.TrimSpace(text) == "" {
		wanted[triage.LabelBug] = true
		wanted[triage.LabelFeature] = true
		wanted[triage.LabelQuestion] = true
		return wanted, nil
	}

	for _, part := range strings.Split(text, ",") {
		label := triage.Label(strings.ToLower(strings.TrimSpace(part)))

		if !triage.IsValidLabel(label) {
			return nil, fmt.Errorf("unknown class %q in -only (use bug, feature or question)", part)
		}

		wanted[label] = true
	}

	return wanted, nil
}

// loadSkipNumbers reads the issue numbers from the -skip file.
// An empty path means nothing is skipped.
func loadSkipNumbers(path string) (map[int]bool, error) {
	skip := map[int]bool{}

	if path == "" {
		return skip, nil
	}

	examples, err := dataset.ReadJSONL(path)
	if err != nil {
		return nil, fmt.Errorf("load skip file: %w", err)
	}

	for _, example := range examples {
		skip[example.Number] = true
	}

	fmt.Printf("skipping %d issues already listed in %s\n", len(skip), path)
	return skip, nil
}

// checkOutputPath refuses to overwrite an existing file unless force is set,
// so a rerun can never destroy labels you already reviewed.
func checkOutputPath(path string, force bool) error {
	_, err := os.Stat(path)
	if errors.Is(err, os.ErrNotExist) {
		return nil
	}
	if err != nil {
		return fmt.Errorf("check output file: %w", err)
	}

	if force {
		return nil
	}

	return fmt.Errorf("%s already exists and may hold reviewed labels: choose another -out, or pass -force to overwrite it", path)
}

// fetchClass collects up to limit issues that carry source.repoLabel.
func fetchClass(
	ctx context.Context,
	httpClient *http.Client,
	token string,
	repo string,
	source classSource,
	allSources []classSource,
	skipNumbers map[int]bool,
	limit int,
) ([]dataset.Example, error) {
	var examples []dataset.Example

	for page := 1; page <= maxPages; page++ {
		issues, err := fetchPage(ctx, httpClient, token, repo, source.repoLabel, page)
		if err != nil {
			return nil, err
		}

		if len(issues) == 0 {
			break
		}

		for _, issue := range issues {
			// The issues endpoint also returns pull requests. Skip them.
			if issue.PullRequest != nil {
				continue
			}

			// Skip issues we already have (for example ones that were reviewed).
			if skipNumbers[issue.Number] {
				continue
			}

			// Skip issues that carry two of our labels, such as bug and support.
			// Even the maintainers disagreed about those, so they would be noise.
			if hasOtherClassLabel(issue, source, allSources) {
				continue
			}

			example := dataset.Example{
				Number:      issue.Number,
				URL:         issue.HTMLURL,
				Title:       issue.Title,
				Body:        issue.Body,
				Label:       source.label,
				SourceLabel: source.repoLabel,
				Reviewed:    false,
			}
			examples = append(examples, example)

			if len(examples) == limit {
				return examples, nil
			}
		}
	}

	return examples, nil
}

// hasOtherClassLabel reports whether the issue also has a different class label.
func hasOtherClassLabel(issue githubIssue, source classSource, allSources []classSource) bool {
	for _, issueLabel := range issue.Labels {
		for _, other := range allSources {
			if strings.EqualFold(other.repoLabel, source.repoLabel) {
				continue
			}
			if strings.EqualFold(issueLabel.Name, other.repoLabel) {
				return true
			}
		}
	}
	return false
}

// fetchPage asks the GitHub API for one page of issues with the given label.
func fetchPage(
	ctx context.Context,
	httpClient *http.Client,
	token string,
	repo string,
	label string,
	page int,
) ([]githubIssue, error) {
	query := url.Values{}
	query.Set("state", "all")
	query.Set("labels", label)
	query.Set("per_page", "100")
	query.Set("page", strconv.Itoa(page))

	endpoint := fmt.Sprintf("https://api.github.com/repos/%s/issues?%s", repo, query.Encode())

	request, err := http.NewRequestWithContext(ctx, http.MethodGet, endpoint, nil)
	if err != nil {
		return nil, fmt.Errorf("build request: %w", err)
	}

	request.Header.Set("Accept", "application/vnd.github+json")
	request.Header.Set("X-GitHub-Api-Version", "2022-11-28")
	request.Header.Set("User-Agent", "issue-triage-fetchissues")
	if token != "" {
		request.Header.Set("Authorization", "Bearer "+token)
	}

	response, err := httpClient.Do(request)
	if err != nil {
		return nil, fmt.Errorf("send request: %w", err)
	}
	defer response.Body.Close()

	if response.StatusCode != http.StatusOK {
		return nil, fmt.Errorf("github returned %s (rate limit remaining: %s)",
			response.Status, response.Header.Get("X-RateLimit-Remaining"))
	}

	var issues []githubIssue
	err = json.NewDecoder(response.Body).Decode(&issues)
	if err != nil {
		return nil, fmt.Errorf("decode response: %w", err)
	}

	return issues, nil
}
