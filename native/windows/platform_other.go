//go:build !windows

package main

import "os/exec"

func hideConsole(cmd *exec.Cmd) {}

func openDefaultBrowser(url string) error {
	return exec.Command("xdg-open", url).Start()
}
