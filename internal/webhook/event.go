package webhook

// IssueEvent is the part of GitHub's "issues" webhook payload that we use.
// GitHub sends many more fields, and the JSON decoder ignores the ones we do not list.
type IssueEvent struct {
	Action     string     `json:"action"`
	Issue      Issue      `json:"issue"`
	Repository Repository `json:"repository"`
}

// Issue is the issue that the event is about.
type Issue struct {
	Number  int    `json:"number"`
	Title   string `json:"title"`
	Body    string `json:"body"`
	HTMLURL string `json:"html_url"`
}

// Repository is the repository that the issue belongs to.
type Repository struct {
	FullName string `json:"full_name"`
}
