import { e2eSignInBOn, handleSignInBLink, onSignInBChange } from '../signInB';

it('the link turns sign-in B on and off and says so; any other link is left alone', () => {
  jest.spyOn(console, 'log').mockImplementation(() => undefined);
  const heard = jest.fn();
  const off = onSignInBChange(heard);
  expect(e2eSignInBOn()).toBe(false);
  expect(handleSignInBLink('revisely://e2e/beginner-path?on=1')).toBe(false);
  expect(heard).not.toHaveBeenCalled();
  expect(handleSignInBLink('revisely://e2e/sign-in-b?on=1')).toBe(true);
  expect(e2eSignInBOn()).toBe(true);
  expect(handleSignInBLink('revisely://e2e/sign-in-b?on=0')).toBe(true);
  expect(e2eSignInBOn()).toBe(false);
  expect(heard).toHaveBeenCalledTimes(2);
  off();
  handleSignInBLink('revisely://e2e/sign-in-b?on=1');
  expect(heard).toHaveBeenCalledTimes(2);
  handleSignInBLink('revisely://e2e/sign-in-b?on=0');
});
