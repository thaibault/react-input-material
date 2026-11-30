// #!/usr/bin/env babel-node
// -*- coding: utf-8 -*-
/** @module harness */
'use strict'

import type {Locator} from 'playwright-core'

/**
 * Creates a test harness to interact with a checkbox component.
 * @param parent - Locator of the checkbox component.
 * @returns Locators and helpers to check, uncheck and query the checkbox.
 */
export const checkboxInput = (parent: Locator) => {
    const inputNode = parent.locator('input')

    return {
        main: parent,
        inputNode,

        check: inputNode.check.bind(inputNode),
        uncheck: inputNode.uncheck.bind(inputNode),
        setChecked: inputNode.setChecked.bind(inputNode),

        isChecked: () => inputNode.isChecked()
    }
}

export default checkboxInput
